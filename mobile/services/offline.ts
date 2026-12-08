import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { useSyncExternalStore } from 'react';
import api from './api';
import { mensagemDeErro } from '@/utils/erros';

/**
 * Modo híbrido offline/online.
 * - Criações/edições feitas sem internet (ou que falham por erro de rede) vão para uma fila local
 *   (AsyncStorage → localStorage na web) com um UUID do cliente.
 * - "Sincronizar" envia a fila em ordem de dependência (apiário → colmeia → vistoria/produção → lote),
 *   trocando ids locais ("local:<uuid>") pelos ids do servidor e enviando `Idempotency-Key: <uuid>`
 *   nos POSTs, para que uma repetição nunca duplique o registro.
 * - O item só sai da fila quando o servidor confirma. Erros ficam visíveis por item, com nova tentativa.
 * - As últimas listas carregadas ficam em cache para leitura sem internet.
 * - Fila, mapa de ids e cache são separados por produtor (chave com o id). Ao sair, a fila do usuário
 *   continua guardada no aparelho (volta quando ele entrar de novo) e outro usuário não a vê nem a envia.
 */

export type TipoRegistro = 'apiario' | 'colmeia' | 'insumo' | 'vistoria' | 'producao' | 'lote' | 'outro';

export interface ItemFila {
  uuid: string;
  tipo: TipoRegistro;
  metodo: 'POST' | 'PUT';
  url: string;
  corpo: any;
  /** Dados para exibir o item nas listas enquanto pendente (nome, apiário etc.). */
  exibicao?: Record<string, any>;
  descricao: string;
  criadoEm: string;
  tentativas: number;
  erro?: string | null;
}

// Chaves antigas (globais, antes da separação por usuário). Só lidas uma vez, na migração.
const CHAVE_FILA_LEGADA = '@offline:fila';
const CHAVE_IDS_LEGADA = '@offline:ids';
const PREFIXO_CACHE_LEGADO = '@offline:cache:';
const CACHE_POR_USUARIO = /^@offline:cache:u\d+:/;

type Dono = number | null;
const sufixo = (dono: Dono) => (dono == null ? 'anonimo' : String(dono));
const chaveFila = (dono: Dono) => `@offline:fila:${sufixo(dono)}`;
const chaveIds = (dono: Dono) => `@offline:ids:${sufixo(dono)}`;
const prefixoCache = (dono: Dono) => `@offline:cache:u${sufixo(dono)}:`;
const ORDEM: TipoRegistro[] = ['apiario', 'colmeia', 'insumo', 'vistoria', 'producao', 'lote', 'outro'];
const TEM_LOCAL = /local:[0-9a-f-]{36}/;

let usuarioAtual: Dono = null;
let fila: ItemFila[] = [];
let carregada = false;
let sincronizando = false;
const ouvintes = new Set<() => void>();
let instantaneo = { fila, sincronizando };
const avisar = () => {
  instantaneo = { fila, sincronizando };
  ouvintes.forEach((f) => f());
};

export const novoUuid = (): string => {
  const c = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
};

export const idLocal = (uuid: string) => `local:${uuid}`;
export const ehIdLocal = (id: unknown) => typeof id === 'string' && id.startsWith('local:');

export function estaOnline(): boolean {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'onLine' in navigator) return navigator.onLine;
  return true;
}

/** Erro sem resposta do servidor (sem internet, DNS, CORS de rede, tempo esgotado). */
export const ehErroDeRede = (e: any) => !!e && !e.response && (e.code === 'ERR_NETWORK' || e.code === 'ECONNABORTED' || e.message === 'Network Error' || e.code === 'ETIMEDOUT');

async function lerFila(dono: Dono): Promise<ItemFila[]> {
  try {
    const bruto = await AsyncStorage.getItem(chaveFila(dono));
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function carregar() {
  if (carregada) return;
  const dono = usuarioAtual;
  const lista = await lerFila(dono);
  // O usuário pode ter mudado enquanto lia (login/logout): descarta a leitura antiga.
  if (usuarioAtual !== dono || carregada) return;
  fila = lista;
  carregada = true;
  avisar();
}

async function salvar() {
  await AsyncStorage.setItem(chaveFila(usuarioAtual), JSON.stringify(fila));
  avisar();
}

async function mapaIds(dono: Dono): Promise<Record<string, number>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(chaveIds(dono))) || '{}');
  } catch {
    return {};
  }
}

/**
 * Dono de um item pelo id do produtor na URL (`/produtor/{id}` ou `/{recurso}/{id}` nas criações)
 * e, se houver, no corpo (`produtor_id`/`produtorId`). Sem prova, ou com URL e corpo divergentes: null.
 */
export function donoDoItem(item: Pick<ItemFila, 'url' | 'corpo'>): number | null {
  const caminho = String(item.url ?? '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  let daUrl: number | null = null;
  const m1 = caminho.match(/\/produtor\/(\d+)(?:\/|$)/);
  const m2 = caminho.match(/^\/?(?:apiarios|insumos|producoes|lotes)\/(\d+)\/?$/);
  if (m1) daUrl = Number(m1[1]);
  else if (m2) daUrl = Number(m2[1]);
  const c = item.corpo && typeof item.corpo === 'object' ? item.corpo : {};
  const bruto = c.produtor_id ?? c.produtorId;
  const doCorpo = bruto != null && /^\d+$/.test(String(bruto)) ? Number(bruto) : null;
  if (daUrl != null && doCorpo != null && daUrl !== doCorpo) return null;
  return daUrl ?? doCorpo;
}

/**
 * Versões anteriores guardavam fila e ids sem dono (chave global). Ao entrar, cada usuário recebe
 * só os itens que comprovadamente são dele (id do produtor na URL/corpo). Os de outro produtor ou
 * de dono desconhecido continuam na chave antiga, intactos, até o dono entrar. Nada é apagado:
 * a chave antiga só sai quando fica vazia. O cache global antigo (só leitura) é descartado.
 */
async function migrarDadosLegados(dono: number) {
  try {
    const brutoFila = await AsyncStorage.getItem(CHAVE_FILA_LEGADA);
    const brutoIds = await AsyncStorage.getItem(CHAVE_IDS_LEGADA);
    let restante: ItemFila[] = [];
    if (brutoFila) {
      const legada: ItemFila[] = JSON.parse(brutoFila);
      const lista = Array.isArray(legada) ? legada : [];
      const meus = lista.filter((i) => donoDoItem(i) === dono);
      restante = lista.filter((i) => donoDoItem(i) !== dono);
      if (meus.length) {
        // Grava primeiro na fila do usuário e só depois reduz a antiga: uma falha no meio duplica
        // (o uuid evita repetir), mas nunca perde item.
        const atual = await lerFila(dono);
        const uuids = new Set(atual.map((i) => i.uuid));
        await AsyncStorage.setItem(chaveFila(dono), JSON.stringify([...atual, ...meus.filter((i) => !uuids.has(i.uuid))]));
        if (restante.length) await AsyncStorage.setItem(CHAVE_FILA_LEGADA, JSON.stringify(restante));
        else await AsyncStorage.removeItem(CHAVE_FILA_LEGADA);
      }
    }
    if (brutoIds) {
      // O mapa uuid -> id do servidor só serve para resolver dependências; copiá-lo não expõe dados.
      const ids = { ...JSON.parse(brutoIds), ...(await mapaIds(dono)) };
      await AsyncStorage.setItem(chaveIds(dono), JSON.stringify(ids));
      if (!restante.length) await AsyncStorage.removeItem(CHAVE_IDS_LEGADA);
    }
    const legados = (await AsyncStorage.getAllKeys()).filter(
      (k) => k.startsWith(PREFIXO_CACHE_LEGADO) && !CACHE_POR_USUARIO.test(k) && !k.startsWith(prefixoCache(null)),
    );
    if (legados.length) await AsyncStorage.multiRemove(legados);
  } catch (e) {
    console.warn('[offline] migração da fila antiga falhou', e);
  }
}

/**
 * Define o dono da fila/cache (chamado pelo AuthContext ao entrar, ao restaurar a sessão e ao sair).
 * `null` = ninguém logado: a fila em memória fica vazia, mas a do usuário anterior continua salva.
 */
export async function definirUsuarioOffline(produtorId: number | null) {
  if (produtorId === usuarioAtual && carregada) return;
  usuarioAtual = produtorId;
  fila = [];
  carregada = false;
  avisar();
  if (produtorId == null) return;
  await migrarDadosLegados(produtorId);
  await carregar();
}

/** Produtor dono dos dados locais no momento (null = ninguém logado). */
export const produtorOfflineAtual = (): number | null => usuarioAtual;

/** Apaga somente o cache de leitura do usuário (a fila de envios pendentes é preservada). */
export async function limparCacheDoUsuario(produtorId: number | null) {
  if (produtorId == null) return;
  try {
    const chaves = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefixoCache(produtorId)));
    if (chaves.length) await AsyncStorage.multiRemove(chaves);
  } catch {
    /* cache é descartável */
  }
}

export async function obterFila(): Promise<ItemFila[]> {
  await carregar();
  return fila;
}

/** Hook: fila atual e se está sincronizando (atualiza a interface automaticamente). */
export function useFilaOffline() {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      carregar();
      return () => ouvintes.delete(f);
    },
    () => instantaneo,
    () => instantaneo,
  );
}

async function enfileirar(item: Omit<ItemFila, 'criadoEm' | 'tentativas'>) {
  await carregar();
  fila = [...fila.filter((i) => i.uuid !== item.uuid), { ...item, criadoEm: new Date().toISOString(), tentativas: 0, erro: null }];
  await salvar();
}

/** Itens pendentes de um tipo, no formato das listas (com `pendente: true`). */
export async function pendentesDoTipo(tipo: TipoRegistro): Promise<any[]> {
  await carregar();
  return fila
    .filter((i) => i.tipo === tipo && i.metodo === 'POST')
    .map((i) => ({ ...i.corpo, ...i.exibicao, id: idLocal(i.uuid), pendente: true, erroSincronizacao: i.erro ?? null }));
}

/**
 * POST de criação com fila offline. Online: envia com Idempotency-Key. Sem internet ou erro de rede:
 * guarda na fila e devolve o registro com id local e `pendente: true`.
 */
export async function criarOuEnfileirar<T = any>(
  tipo: TipoRegistro,
  url: string,
  corpo: any,
  descricao: string,
  exibicao?: Record<string, any>,
): Promise<T & { pendente?: boolean }> {
  const uuid = novoUuid();
  const dependeDeLocal = TEM_LOCAL.test(url + JSON.stringify(corpo));
  if (estaOnline() && !dependeDeLocal) {
    try {
      const { data } = await api.post<T>(url, corpo, { headers: { 'Idempotency-Key': uuid } });
      return data as T & { pendente?: boolean };
    } catch (e) {
      if (!ehErroDeRede(e)) throw e;
    }
  }
  await enfileirar({ uuid, tipo, metodo: 'POST', url, corpo, descricao, exibicao });
  return { ...corpo, ...exibicao, id: idLocal(uuid), pendente: true } as any;
}

/** PUT de edição com fila offline (PUT é idempotente; reenviar não duplica). */
export async function atualizarOuEnfileirar<T = any>(tipo: TipoRegistro, url: string, corpo: any, descricao: string): Promise<T & { pendente?: boolean }> {
  if (estaOnline() && !TEM_LOCAL.test(url + JSON.stringify(corpo))) {
    try {
      const { data } = await api.put<T>(url, corpo);
      return data as T & { pendente?: boolean };
    } catch (e) {
      if (!ehErroDeRede(e)) throw e;
    }
  }
  await enfileirar({ uuid: novoUuid(), tipo, metodo: 'PUT', url, corpo, descricao });
  return { ...corpo, pendente: true } as any;
}

/** Troca ids locais pelos do servidor; retorna null se algum ainda não foi sincronizado. */
function resolver(texto: string, ids: Record<string, number>): string | null {
  let faltando = false;
  const r = texto.replace(/"local:([0-9a-f-]{36})"|local:([0-9a-f-]{36})/g, (m, aspas, solto) => {
    const id = ids[aspas ?? solto];
    if (id == null) {
      faltando = true;
      return m;
    }
    return String(id);
  });
  return faltando ? null : r;
}

export interface ResultadoSincronizacao {
  enviados: number;
  pendentes: number;
  erros: number;
  semInternet: boolean;
  sessaoExpirada?: boolean;
}

/** Envia a fila em ordem de dependência. Nunca apaga um item sem confirmação do servidor. */
export async function sincronizar(): Promise<ResultadoSincronizacao> {
  await carregar();
  if (sincronizando || usuarioAtual == null) return { enviados: 0, pendentes: fila.length, erros: 0, semInternet: false };
  sincronizando = true;
  avisar();
  // A sincronização pertence a quem a iniciou: se a sessão cair no meio (401/logout), ela para e
  // grava o resultado na fila desse usuário, sem tocar na de outra pessoa.
  const dono = usuarioAtual;
  let lista = fila;
  const atual = () => (usuarioAtual === dono ? fila : lista);
  const persistir = async () => {
    lista = [...atual()];
    await AsyncStorage.setItem(chaveFila(dono), JSON.stringify(lista));
    if (usuarioAtual === dono) {
      fila = lista;
      avisar();
    }
  };
  let enviados = 0;
  let semInternet = false;
  let sessaoExpirada = false;
  try {
    const ids = await mapaIds(dono);
    const ordenada = [...fila].sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo) || a.criadoEm.localeCompare(b.criadoEm));
    for (const item of ordenada) {
      if (usuarioAtual !== dono) break;
      const donoItem = donoDoItem(item);
      if (donoItem != null && donoItem !== dono) {
        // Defesa: nunca envia registro de outro produtor com a sessão deste.
        item.erro = 'Este registro é de outra conta e não será enviado por esta.';
        continue;
      }
      const url = resolver(item.url, ids);
      const corpoTxt = resolver(JSON.stringify(item.corpo ?? null), ids);
      if (url == null || corpoTxt == null) {
        item.erro = 'Aguardando o envio do registro do qual este depende.';
        continue;
      }
      try {
        const corpo = JSON.parse(corpoTxt);
        const resp =
          item.metodo === 'POST'
            ? await api.post(url, corpo, { headers: { 'Idempotency-Key': item.uuid } })
            : await api.put(url, corpo);
        if (item.metodo === 'POST' && resp.data?.id != null) {
          ids[item.uuid] = resp.data.id;
          await AsyncStorage.setItem(chaveIds(dono), JSON.stringify(ids));
        }
        lista = atual().filter((i) => i.uuid !== item.uuid);
        if (usuarioAtual === dono) fila = lista;
        enviados++;
        await persistir();
      } catch (e: any) {
        item.tentativas += 1;
        if (ehErroDeRede(e)) {
          item.erro = 'Sem conexão com o servidor.';
          semInternet = true;
          break;
        }
        if (e?.response?.status === 401) {
          // Sessão expirada: nada mais vai passar. Para aqui; o item continua guardado para depois do login.
          item.erro = 'Sua sessão expirou. Entre de novo para enviar.';
          sessaoExpirada = true;
          break;
        }
        item.erro = mensagemDeErro(e, 'Não foi possível enviar.');
      }
    }
  } finally {
    sincronizando = false;
    await persistir();
  }
  const restante = atual();
  return { enviados, pendentes: restante.length, erros: restante.filter((i) => i.erro).length, semInternet, sessaoExpirada };
}

/** Remove um item da fila (somente por ação explícita do usuário, com confirmação). */
export async function descartarItem(uuid: string) {
  await carregar();
  fila = fila.filter((i) => i.uuid !== uuid);
  await salvar();
}

/**
 * Leitura com cache: online guarda a resposta; sem rede devolve a última lista salva.
 * Os itens pendentes do tipo informado são acrescentados (marcados `pendente: true`).
 */
export async function lerComCache<T>(chave: string, buscar: () => Promise<T[]>, tipoPendentes?: TipoRegistro): Promise<T[]> {
  let dados: T[];
  const chaveCache = prefixoCache(usuarioAtual) + chave;
  try {
    dados = await buscar();
    if (usuarioAtual != null) AsyncStorage.setItem(chaveCache, JSON.stringify(dados)).catch(() => {});
  } catch (e) {
    if (!ehErroDeRede(e)) throw e;
    // Sem rede: última lista salva; sem cache, lista vazia (os pendentes do aparelho ainda aparecem).
    const bruto = usuarioAtual == null ? null : await AsyncStorage.getItem(chaveCache).catch(() => null);
    dados = bruto ? JSON.parse(bruto) : [];
  }
  if (!tipoPendentes) return dados;
  const pend = await pendentesDoTipo(tipoPendentes);
  return [...dados, ...(pend as T[])];
}

// Web: sincroniza automaticamente quando a conexão volta.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    obterFila().then((f) => {
      if (f.length) sincronizar();
    });
  });
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { produtorOfflineAtual } from '@/services/offline';

/**
 * Sugestões inteligentes: lembra a última escolha de cada seletor e um histórico de valores
 * digitados por campo (local), combinados com os valores já cadastrados pelo produtor (API).
 * Tudo é separado por produtor (chave com o id), como a fila offline: outro usuário no mesmo
 * aparelho não vê estes valores. Sem ninguém logado, nada é lido nem gravado.
 */
const PREFIXO_ESCOLHA = '@ultima_escolha:';
const PREFIXO_HIST = '@historico:';
const POR_USUARIO = /^u\d+:/;
export const MAX_HIST = 20; // itens por campo
export const MAX_ITEM = 120; // caracteres por item

const chave = (prefixo: string, campo: string) => {
  const id = produtorOfflineAtual();
  return id == null ? null : `${prefixo}u${id}:${campo}`;
};

/**
 * Descarta (uma vez por execução) o histórico antigo, global, sem dono comprovado.
 * Não é atribuído a nenhum usuário.
 */
let legadoDescartado: Promise<void> | null = null;
export function descartarHistoricoLegado(): Promise<void> {
  if (!legadoDescartado) {
    legadoDescartado = (async () => {
      try {
        const chaves = (await AsyncStorage.getAllKeys()).filter((k) =>
          [PREFIXO_HIST, PREFIXO_ESCOLHA].some((p) => k.startsWith(p) && !POR_USUARIO.test(k.slice(p.length))),
        );
        if (chaves.length) await AsyncStorage.multiRemove(chaves);
      } catch {
        /* histórico é descartável */
      }
    })();
  }
  return legadoDescartado;
}

export async function lembrarEscolha(campo: string, valor: string) {
  const k = chave(PREFIXO_ESCOLHA, campo);
  if (!valor || !k) return;
  await descartarHistoricoLegado();
  await AsyncStorage.setItem(k, String(valor).slice(0, MAX_ITEM)).catch(() => {});
}

export async function ultimaEscolha(campo: string): Promise<string | null> {
  const k = chave(PREFIXO_ESCOLHA, campo);
  if (!k) return null;
  try {
    await descartarHistoricoLegado();
    return await AsyncStorage.getItem(k);
  } catch {
    return null;
  }
}

export async function lerHistorico(campo: string): Promise<string[]> {
  const k = chave(PREFIXO_HIST, campo);
  if (!k) return [];
  try {
    await descartarHistoricoLegado();
    const bruto = await AsyncStorage.getItem(k);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista.filter((v) => typeof v === 'string').slice(0, MAX_HIST) : [];
  } catch {
    return [];
  }
}

/** Registra valores digitados (os mais recentes primeiro, sem repetição, tamanho limitado). */
export async function registrarHistorico(campo: string, ...valores: (string | null | undefined)[]) {
  const k = chave(PREFIXO_HIST, campo);
  if (!k) return;
  const novos = valores.map((v) => String(v ?? '').trim().slice(0, MAX_ITEM).trim()).filter(Boolean);
  if (!novos.length) return;
  const atual = await lerHistorico(campo);
  const lista = [...novos, ...atual.filter((v) => !novos.some((n) => n.toLowerCase() === v.toLowerCase()))].slice(0, MAX_HIST);
  await AsyncStorage.setItem(k, JSON.stringify(lista)).catch(() => {});
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Filtra sugestões pelo texto digitado (ignora acentos/maiúsculas), por frequência. */
export function filtrarSugestoes(candidatos: (string | null | undefined)[], texto: string, limite = 5): string[] {
  const freq = new Map<string, number>();
  const original = new Map<string, string>();
  candidatos.forEach((c) => {
    const v = String(c ?? '').trim();
    if (!v) return;
    const k = semAcento(v);
    freq.set(k, (freq.get(k) ?? 0) + 1);
    if (!original.has(k)) original.set(k, v);
  });
  const t = semAcento(texto.trim());
  return [...freq.entries()]
    .filter(([k]) => (t ? k.includes(t) && k !== t : true))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limite)
    .map(([k]) => original.get(k)!);
}

/** Remove um valor do histórico local do campo (comparação sem acento/maiúsculas). Retorna a lista nova. */
export async function removerDoHistorico(campo: string, valor: string): Promise<string[]> {
  const k = chave(PREFIXO_HIST, campo);
  if (!k) return [];
  const alvo = semAcento(String(valor ?? '').trim());
  const lista = (await lerHistorico(campo)).filter((v) => semAcento(v.trim()) !== alvo);
  await AsyncStorage.setItem(k, JSON.stringify(lista)).catch(() => {});
  return lista;
}

/** De onde vem cada opção do combobox (ordem de prioridade). */
export type OrigemOpcao = 'salva' | 'cadastrada' | 'comum';
export interface OpcaoSugestao {
  valor: string;
  origem: OrigemOpcao;
}

/**
 * Junta as opções sem repetir (ignora acentos/maiúsculas), nesta ordem: salvas pelo produtor
 * neste aparelho, já cadastradas no servidor, listas fixas. Com `texto`, filtra pelo trecho
 * digitado; `ocultarIgual` tira a opção idêntica ao texto (não faz sentido sugerir o que já está escrito).
 */
export function montarOpcoes(
  fontes: { salvas?: (string | null | undefined)[]; cadastradas?: (string | null | undefined)[]; comuns?: (string | null | undefined)[] },
  texto = '',
  { limite, ocultarIgual = false }: { limite?: number; ocultarIgual?: boolean } = {},
): OpcaoSugestao[] {
  const vistos = new Set<string>();
  const saida: OpcaoSugestao[] = [];
  const t = semAcento(texto.trim());
  const add = (lista: (string | null | undefined)[] | undefined, origem: OrigemOpcao) =>
    (lista ?? []).forEach((c) => {
      const v = String(c ?? '').trim();
      if (!v) return;
      const k = semAcento(v);
      if (vistos.has(k)) return;
      vistos.add(k);
      if (t && !k.includes(t)) return;
      if (ocultarIgual && k === t) return;
      saida.push({ valor: v, origem });
    });
  add(fontes.salvas, 'salva');
  add(fontes.cadastradas, 'cadastrada');
  add(fontes.comuns, 'comum');
  return limite ? saida.slice(0, limite) : saida;
}

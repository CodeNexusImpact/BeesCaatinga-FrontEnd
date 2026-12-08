/**
 * Busca de endereço pelo CEP em serviços públicos e gratuitos (sem chave):
 * BrasilAPI (com coordenadas aproximadas, quando houver) e, se falhar, ViaCEP.
 *
 * Usa `fetch` direto — NÃO usa o cliente `api` (sem interceptor, sem JWT).
 * Nunca lança erro: quem chama decide o que mostrar e o formulário segue editável (app funciona offline).
 * Domínios liberados no `connect-src` da CSP (vercel.json).
 */

export interface EnderecoCep {
  estado: string;
  cidade: string;
  bairro: string;
  rua: string;
  /** Coordenadas aproximadas do CEP (só a BrasilAPI informa, e nem sempre). */
  coordenadas?: { latitude: number; longitude: number };
}

export type ResultadoCep =
  | { status: 'ok'; endereco: EnderecoCep }
  | { status: 'nao_encontrado' }
  | { status: 'falha' };

const TIMEOUT_MS = 4000; // por serviço (pior caso ~8 s, sem travar o formulário)
const cache = new Map<string, ResultadoCep>();

/** Só os dígitos; válido quando tem 8. */
export const digitosCep = (cep: string) => String(cep ?? '').replace(/\D/g, '');

type Resposta = { http: number; corpo: any } | null;

async function obterJson(url: string): Promise<Resposta> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(url, { signal: controle.signal, headers: { Accept: 'application/json' } });
    const corpo = await resp.json().catch(() => null);
    return { http: resp.status, corpo };
  } catch {
    return null; // sem internet, timeout ou bloqueio
  } finally {
    clearTimeout(timer);
  }
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function coordenadasBrasilApi(corpo: any): EnderecoCep['coordenadas'] {
  const c = corpo?.location?.coordinates;
  const latitude = Number(c?.latitude);
  const longitude = Number(c?.longitude);
  if (!c?.latitude || !c?.longitude || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) return undefined;
  return { latitude, longitude };
}

/** Busca o endereço do CEP (8 dígitos). Resultados válidos ficam em memória durante a sessão. */
export async function buscarCep(cep: string): Promise<ResultadoCep> {
  const d = digitosCep(cep);
  if (d.length !== 8) return { status: 'nao_encontrado' };
  const emCache = cache.get(d);
  if (emCache) return emCache;

  // 1) BrasilAPI v2 (mesmos campos da v1 + coordenadas, quando houver)
  const brasil = await obterJson(`https://brasilapi.com.br/api/cep/v2/${d}`);
  if (brasil?.http === 200 && brasil.corpo?.city) {
    const r: ResultadoCep = {
      status: 'ok',
      endereco: {
        estado: texto(brasil.corpo.state),
        cidade: texto(brasil.corpo.city),
        bairro: texto(brasil.corpo.neighborhood),
        rua: texto(brasil.corpo.street),
        coordenadas: coordenadasBrasilApi(brasil.corpo),
      },
    };
    cache.set(d, r);
    return r;
  }

  // 2) ViaCEP (também quando a BrasilAPI responde 404 por falha dos provedores dela)
  const via = await obterJson(`https://viacep.com.br/ws/${d}/json/`);
  if (via?.http === 200 && via.corpo && !via.corpo.erro && via.corpo.localidade) {
    const r: ResultadoCep = {
      status: 'ok',
      endereco: {
        estado: texto(via.corpo.uf),
        cidade: texto(via.corpo.localidade),
        bairro: texto(via.corpo.bairro),
        rua: texto(via.corpo.logradouro),
      },
    };
    cache.set(d, r);
    return r;
  }

  // Só o ViaCEP responde "não existe" de forma inequívoca ({ erro: true }). O 404 da BrasilAPI também
  // aparece quando os provedores dela falham, e erro de rede/timeout não prova nada: viram "falha".
  if (via?.http === 200 && !!via.corpo?.erro) {
    const r: ResultadoCep = { status: 'nao_encontrado' };
    cache.set(d, r);
    return r;
  }
  return { status: 'falha' }; // não guarda: pode voltar a internet
}

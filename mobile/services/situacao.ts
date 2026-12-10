import { ehIdLocal, estaOnline } from './offline';

/**
 * Inativar/reativar apiário e colmeia (D-001) exige internet: a troca de situação depende de regras do
 * servidor (ex.: 409 com colmeia ativa) e não entra na fila offline, que só guarda criações e edições.
 */
export function exigirConexao(...ids: (number | string | null | undefined)[]) {
  if (ids.some((id) => ehIdLocal(id))) {
    throw new Error('Este registro ainda não foi enviado ao servidor. Sincronize antes de inativar ou reativar.');
  }
  if (!estaOnline()) {
    throw new Error('Para inativar ou reativar é preciso estar com internet. Conecte-se e tente de novo.');
  }
}

/** Ausência do campo (API antiga, registro pendente) conta como ativo. */
export const apiarioAtivo = (a?: { ativo?: boolean | null } | null) => a?.ativo !== false;
export const colmeiaAtiva = (c?: { ativa?: boolean | null; statusColmeia?: string | null } | null) => c?.ativa !== false && c?.statusColmeia !== 'INATIVO';

/**
 * Seletores (D-001): só ativos; na edição de registro antigo, o valor atual continua aparecendo
 * mesmo inativo, com "(inativo)"/"(inativa)" no rótulo.
 */
export function filtrarParaSeletor<T>(lista: T[], ativo: (x: T) => boolean, id: (x: T) => string, atual?: string | null): T[] {
  return (lista ?? []).filter((x) => ativo(x) || (!!atual && id(x) === String(atual)));
}
export const rotuloSituacao = (rotulo: string, ativo: boolean, feminino = false) => (ativo ? rotulo : `${rotulo} (${feminino ? 'inativa' : 'inativo'})`);

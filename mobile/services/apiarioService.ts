import api from './api';
import { atualizarOuEnfileirar, criarOuEnfileirar, lerComCache } from './offline';
import { exigirConexao } from './situacao';
import { ApiarioCriadoDTO, ApiarioRetornoDTO, ApiarioAtualizadoDTO } from '@/types/apiario';

export const listarApiariosPorProdutor = async (produtorId: number | string): Promise<ApiarioRetornoDTO[]> =>
  lerComCache(`apiarios:${produtorId}`, async () => (await api.get<ApiarioRetornoDTO[]>(`/apiarios/${produtorId}`)).data ?? [], 'apiario');

export const cadastrarApiario = async (produtorId: number, apiario: ApiarioCriadoDTO): Promise<ApiarioRetornoDTO & { pendente?: boolean }> =>
  criarOuEnfileirar<ApiarioRetornoDTO>('apiario', `/apiarios/${produtorId}`, apiario, `Apiário ${apiario.nome}`, { colmeias: [] });

export const atualizarApiario = async (apiarioId: number, produtorId: number, apiario: ApiarioAtualizadoDTO): Promise<ApiarioRetornoDTO & { pendente?: boolean }> =>
  atualizarOuEnfileirar<ApiarioRetornoDTO>('apiario', `/apiarios/${apiarioId}/produtor/${produtorId}`, apiario, `Edição do apiário ${apiario.nome ?? ''}`);

/**
 * D-001: apiário não é excluído pelo app, só inativado (nada é apagado; pode ser reativado).
 * 409 se ainda houver colmeia ativa. Precisa de internet (não entra na fila offline).
 */
export const inativarApiario = async (apiarioId: number | string, produtorId: number | string): Promise<ApiarioRetornoDTO> => {
  exigirConexao(apiarioId);
  return (await api.patch<ApiarioRetornoDTO>(`/apiarios/${apiarioId}/produtor/${produtorId}/inativar`)).data;
};

export const reativarApiario = async (apiarioId: number | string, produtorId: number | string): Promise<ApiarioRetornoDTO> => {
  exigirConexao(apiarioId);
  return (await api.patch<ApiarioRetornoDTO>(`/apiarios/${apiarioId}/produtor/${produtorId}/reativar`)).data;
};

export default {
  listarApiariosPorProdutor,
  cadastrarApiario,
  atualizarApiario,
  inativarApiario,
  reativarApiario,
};

import api from './api';
import { atualizarOuEnfileirar, criarOuEnfileirar, lerComCache } from './offline';
import { brParaIso } from '@/utils/datas';
import type { InsumoRetornoDTO } from '@/types/insumos';

// Espelha InsumoRetornoDTO do backend (datas em ISO yyyy-MM-dd).
export interface Insumo {
  id: number;
  dataEntrada: string;
  /** T-017: nome, tipo e observações podem vir null (sem "Não informado" gravado). Exibir com textoOuNaoInformado. */
  nome: string | null;
  tipo: string | null;
  quantidade: number;
  unidadeMedida: string;
  dataValidade?: string | null;
  statusInsumo: string;
  observacoes: string | null;
}

/** Só para exibição: vazio/null vira "Não informado" (na edição o campo fica vazio). */
export const textoOuNaoInformado = (v?: string | null) => (v && v.trim() ? v : 'Não informado');

export const listarInsumos = async (produtorId: number | string): Promise<Insumo[]> =>
  lerComCache(`insumos:${produtorId}`, async () => {
    const { data } = await api.get<Insumo[]>(`/insumos/${produtorId}`);
    return Array.isArray(data) ? data : [];
  }, 'insumo');

export const getInsumos = listarInsumos;

export const buscarInsumoPorId = async (insumoId: number | string, produtorId: number | string): Promise<Insumo> => {
  try {
    const response = await api.get<Insumo>(`/insumos/${insumoId}/produtor/${produtorId}`);
    return response.data;
  } catch (error) {
    console.error(`Erro ao buscar insumo ${insumoId}:`, error);
    throw error;
  }
};

export const cadastrarInsumo = async (produtorId: number | string, dados: any): Promise<Insumo & { pendente?: boolean }> =>
  criarOuEnfileirar<Insumo>('insumo', `/insumos/${produtorId}`, dados, `Insumo ${dados?.nome ?? ''}`, {
    statusInsumo: 'DISPONIVEL',
    dataEntrada: brParaIso(dados?.dataEntrada),
    dataValidade: dados?.dataValidade ? brParaIso(dados.dataValidade) : null,
  });

export const atualizarInsumo = async (insumoId: number | string, produtorId: number | string, dados: any): Promise<Insumo & { pendente?: boolean }> =>
  atualizarOuEnfileirar<Insumo>('insumo', `/insumos/${insumoId}/produtor/${produtorId}`, dados, `Edição do insumo ${dados?.nome ?? insumoId}`);

export const deletarInsumo = async (insumoId: number | string, produtorId: number | string): Promise<void> => {
  try {
    await api.delete(`/insumos/${insumoId}/produtor/${produtorId}`);
  } catch (error) {
    console.error(`Erro ao deletar insumo ${insumoId}:`, error);
    throw error;
  }
};

/**
 * 6. KPIs: Estatísticas analíticas dinâmicas
 */
export const getKpisInsumos = async (produtorId: string | number) => {
  const insumos = await listarInsumos(produtorId);
  
  if (!insumos || insumos.length === 0) {
    return { totalItens: 0, estoqueBaixo: 0, emUso: 0 };
  }

  const totalItens = insumos.length;
  const estoqueBaixo = insumos.filter(i => i.statusInsumo === 'ESTOQUE_BAIXO').length;
  const emUso = insumos.filter(i => i.statusInsumo === 'EM_USO').length;

  return { totalItens, estoqueBaixo, emUso };
};

/**
 * 7. GRÁFICOS: Processamento analítico real para o Dashboard
 */
export const getGraficosInsumos = async (produtorId: string | number) => {
  const insumos = await listarInsumos(produtorId);

  if (!insumos || insumos.length === 0) {
    return { porTipo: [], porStatus: [], raw: [] };
  }

  // Agrupamento por tipoInsumo
  const tipoCount: { [key: string]: number } = {};
  insumos.forEach(i => {
    const tipo = i.tipo || 'Outros';
    tipoCount[tipo] = (tipoCount[tipo] || 0) + 1;
  });

  const dadosPorTipo = Object.entries(tipoCount).map(([name, value]) => ({ name, value }));

  // Agrupamento por statusInsumo
  const statusCount: { [key: string]: number } = {};
  insumos.forEach(i => {
    const status = i.statusInsumo || 'DISPONIVEL';
    statusCount[status] = (statusCount[status] || 0) + 1;
  });

  const coresStatus: { [key: string]: string } = {
    'DISPONIVEL': '#4CAF50',
    'EM_USO': '#2196F3',
    'ESTOQUE_BAIXO': '#F44336',
  };

  const dadosPorStatus = Object.entries(statusCount).map(([status, value]) => ({
    name: status.replace('_', ' '),
    value,
    color: coresStatus[status] || '#9E9E9E'
  }));

  return {
    porTipo: dadosPorTipo,
    porStatus: dadosPorStatus,
    raw: insumos
  };
};

export default {
  listarInsumos,
  getInsumos,
  buscarInsumoPorId,
  cadastrarInsumo,
  atualizarInsumo,
  deletarInsumo,
  getKpisInsumos,
  getGraficosInsumos,
};

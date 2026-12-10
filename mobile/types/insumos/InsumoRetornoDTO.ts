import { StatusInsumo, UnidadeMedida } from './Enums';

// Espelha io.sage.BeesCaatinga.controller.dto.insumo.InsumoRetornoDTO (datas ISO yyyy-MM-dd).
export interface InsumoRetornoDTO {
    id: number;
    dataEntrada: string;
    nome: string | null; // T-017: pode vir null
    tipo: string | null;
    quantidade: number;
    unidadeMedida: UnidadeMedida;
    statusInsumo: StatusInsumo;
    dataValidade?: string | null;
    observacoes: string | null;
}

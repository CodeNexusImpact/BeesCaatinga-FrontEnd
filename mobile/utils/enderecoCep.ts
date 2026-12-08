import type { EnderecoProps } from '@/types/common/Endereco';
import type { EnderecoCep } from '@/services/cep';

/** Regras puras do preenchimento pelo CEP (sem React), usadas por `formEndereco`. */
export type CampoAuto = 'estado' | 'cidade' | 'bairro' | 'rua';
export const CAMPOS_CEP: CampoAuto[] = ['estado', 'cidade', 'bairro', 'rua'];
const CAMPOS = CAMPOS_CEP;
const norm = (v?: string) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

export interface ResultadoMescla {
    endereco: EnderecoProps;
    /** Campos cujo valor final é o do CEP (preenchido agora ou já igual). */
    conferidos: CampoAuto[];
    /** Algum campo digitado à mão é diferente do endereço do CEP. */
    conflito: boolean;
}

/**
 * Junta o endereço do CEP ao formulário. Um campo pode ser trocado quando está vazio, quando foi
 * preenchido pelo CEP (`auto`) ou quando bate com o endereço do CEP anterior (`anterior`, ex.: na
 * edição). Se o CEP novo não traz rua/bairro, esses campos trocáveis são limpos. O que foi digitado
 * à mão nunca é sobrescrito; se divergir do CEP, marca `conflito`.
 */
export function mesclarEnderecoCep(
    base: EnderecoProps,
    doCep: EnderecoCep,
    auto: Partial<Record<CampoAuto, string>>,
    anterior?: EnderecoCep | null,
): ResultadoMescla {
    const endereco: EnderecoProps = { ...base };
    const conferidos: CampoAuto[] = [];
    let conflito = false;
    CAMPOS.forEach((campo) => {
        const atual = (base[campo] ?? '').trim();
        const novo = (doCep[campo] ?? '').trim();
        const trocavel = !atual || atual === auto[campo] || (!!anterior?.[campo] && norm(atual) === norm(anterior[campo]));
        if (trocavel) {
            endereco[campo] = novo;
            if (novo) conferidos.push(campo);
        } else if (novo && norm(atual) === norm(novo)) {
            conferidos.push(campo);
        } else if (novo) {
            conflito = true;
        }
    });
    return { endereco, conferidos, conflito };
}

export function mensagemCep(r: ResultadoMescla): string {
    const { conferidos, conflito, endereco } = r;
    if (conflito) return 'Endereço do CEP diferente do preenchido — confira os campos.';
    if (conferidos.includes('rua') && conferidos.includes('bairro')) return 'Endereço encontrado. Confira e complete com o número.';
    if (conferidos.includes('cidade')) {
        const local = [endereco.cidade, endereco.estado].filter(Boolean).join('/');
        return `Cidade encontrada: ${local}. Preencha a rua e o bairro.`;
    }
    return 'CEP encontrado, mas sem endereço completo. Preencha os campos abaixo.';
}


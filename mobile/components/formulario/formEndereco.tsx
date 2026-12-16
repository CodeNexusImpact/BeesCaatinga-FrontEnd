import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import Input from '@/components/formulario/input';
import CampoSugestao from '@/components/formulario/campoSugestao';
import Icon from '@/components/icon';
import { EnderecoProps } from '@/types/common/Endereco';
import {styles as formStyles} from '@/styles/forms.styles';
import { maskCEP } from '@/utils/masks';
import { buscarCep, digitosCep, ResultadoCep } from '@/services/cep';
import { CAMPOS_CEP as CAMPOS, CampoAuto, mensagemCep, mesclarEnderecoCep } from '@/utils/enderecoCep';
import { UFS } from '@/constants/sugestoes';
import cores from '@/constants/cores';

export type ErrosEndereco = Partial<Record<'cep' | 'rua' | 'bairro' | 'cidade' | 'estado' | 'propriedade', string>>;

interface FormEnderecoProps {
    enderecoInicial: EnderecoProps;
    onEnderecoChange: (endereco: EnderecoProps) => void;
    /** Erros de validação por campo (exibidos abaixo de cada campo). */
    erros?: ErrosEndereco;
}

type StatusCep = { tipo: 'buscando' | 'ok' | 'aviso'; texto: string } | null;

const semCoordenadas = (e: EnderecoProps) => !e.coordenadas || (!Number(e.coordenadas.latitude) && !Number(e.coordenadas.longitude));

const FormEndereco: React.FC<FormEnderecoProps> = ({ enderecoInicial, onEnderecoChange, erros = {} }) => {
    const [endereco, setEndereco] = useState<EnderecoProps>(enderecoInicial);
    const [enderecoAnterior, setEnderecoAnterior] = useState<EnderecoProps>(enderecoInicial);
    const [statusCep, setStatusCep] = useState<StatusCep>(null);

    // Valor atual (para a resposta assíncrona do CEP não usar um estado velho).
    const atual = useRef<EnderecoProps>(enderecoInicial);
    // O que o CEP preencheu sozinho: só esses valores podem ser trocados por uma nova busca.
    const preenchidoAuto = useRef<Partial<Record<CampoAuto | 'coordenadas', string>>>({});
    const ultimaBusca = useRef('');
    // Último CEP aceito (carregado do servidor ou já buscado): base para saber o que "batia" com ele.
    const cepConfirmado = useRef(digitosCep(enderecoInicial.cep));

    // Sincroniza o estado interno se o endereço inicial mudar (ex: carregamento via API)
    if (enderecoInicial !== enderecoAnterior) {
        setEnderecoAnterior(enderecoInicial);
        setEndereco(enderecoInicial);
    }
    // Refs não podem ser alteradas durante a renderização: acompanham o endereço inicial depois dela.
    useEffect(() => {
        atual.current = enderecoInicial;
        cepConfirmado.current = digitosCep(enderecoInicial.cep);
    }, [enderecoInicial]);

    const aplicar = (novo: EnderecoProps) => {
        atual.current = novo;
        setEndereco(novo);
        onEnderecoChange(novo);
    };

    const mostrar = (st: StatusCep) => {
        setStatusCep(st);
        // iOS não tem região "ao vivo": anuncia o texto para o leitor de tela.
        if (st && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(st.texto);
    };

    const preencherPeloCep = async (d: string) => {
        ultimaBusca.current = d;
        mostrar({ tipo: 'buscando', texto: 'Buscando endereço…' });
        const anteriorCep = cepConfirmado.current;
        const [r, anterior] = await Promise.all([
            buscarCep(d),
            anteriorCep.length === 8 && anteriorCep !== d ? buscarCep(anteriorCep) : Promise.resolve<ResultadoCep | null>(null),
        ]);
        if (ultimaBusca.current !== d || digitosCep(atual.current.cep) !== d) return; // CEP mudou durante a busca

        if (r.status !== 'ok') {
            mostrar({
                tipo: 'aviso',
                texto: r.status === 'nao_encontrado'
                    ? 'CEP não encontrado. Confira o número ou preencha o endereço abaixo.'
                    : 'Não deu para buscar o CEP agora (sem internet?). Preencha o endereço abaixo.',
            });
            return;
        }

        const base = atual.current;
        const resultado = mesclarEnderecoCep(base, r.endereco, preenchidoAuto.current, anterior?.status === 'ok' ? anterior.endereco : null);
        CAMPOS.forEach((campo) => {
            if (resultado.endereco[campo] !== base[campo]) preenchidoAuto.current[campo] = resultado.endereco[campo];
        });
        const c = r.endereco.coordenadas;
        const coordAuto = !semCoordenadas(base) && JSON.stringify(base.coordenadas) === preenchidoAuto.current.coordenadas;
        if (semCoordenadas(base) || coordAuto) {
            resultado.endereco.coordenadas = c ?? { latitude: 0, longitude: 0 };
            preenchidoAuto.current.coordenadas = c ? JSON.stringify(c) : undefined;
        }
        cepConfirmado.current = d;
        aplicar(resultado.endereco);
        mostrar({ tipo: resultado.conflito ? 'aviso' : 'ok', texto: mensagemCep(resultado) });
    };

    const handleChange = (field: keyof EnderecoProps, value: string) => {
        const formattedValue = field === 'cep' ? maskCEP(value) : value;
        aplicar({ ...atual.current, [field]: formattedValue });

        if (field === 'cep') {
            const d = digitosCep(formattedValue);
            if (d.length === 8 && d !== ultimaBusca.current) {
                preencherPeloCep(d);
            } else if (d.length < 8) {
                ultimaBusca.current = '';
                setStatusCep(null);
            }
        }
    };

    return (
        <View style={formStyles.formStyle}>
            <View style={styles.campoCep}>
                <Input
                    label="CEP"
                    value={endereco.cep}
                    onChangeText={(value) => handleChange('cep', value)}
                    placeholder="Ex.: 58051-900"
                    keyboardType="numeric"
                    maxLength={15}
                    dica={statusCep ? undefined : 'Digite o CEP e o endereço aparece sozinho.'}
                    testID="campo-cep"
                    erro={erros.cep}
                />
                {statusCep && (
                    <View style={styles.status} accessibilityLiveRegion="polite" testID="status-cep">
                        {statusCep.tipo === 'buscando' && <ActivityIndicator size="small" color={cores.secundaria} accessibilityLabel="Buscando endereço" />}
                        {statusCep.tipo === 'aviso' && <Icon name="warning" size={20} color={cores.aviso} />}
                        <Text style={[styles.statusTexto, statusCep.tipo === 'aviso' && styles.statusAviso]}>{statusCep.texto}</Text>
                    </View>
                )}
            </View>

            <CampoSugestao rotulo="Estado" erro={erros.estado} valor={endereco.estado} onChange={(value) => handleChange('estado', value)} placeholder="Digite o estado" campoApi="estado" campoLocal="endereco.estado" opcoes={UFS} dica="Ex.: PB" />

            <CampoSugestao rotulo="Cidade" erro={erros.cidade} valor={endereco.cidade} onChange={(value) => handleChange('cidade', value)} placeholder="Digite a cidade" campoApi="cidade" campoLocal="endereco.cidade" />

            <CampoSugestao rotulo="Bairro" erro={erros.bairro} valor={endereco.bairro} onChange={(value) => handleChange('bairro', value)} placeholder="Digite o bairro" campoApi="bairro" campoLocal="endereco.bairro" dica="Na zona rural, pode ser o nome do sítio ou comunidade." />

            <CampoSugestao rotulo="Rua" erro={erros.rua} valor={endereco.rua} onChange={(value) => handleChange('rua', value)} placeholder="Digite a rua" campoLocal="endereco.rua" />

            <Input
                label="Número"
                value={endereco.numero}
                onChangeText={(value) => handleChange('numero', value)}
                placeholder="Digite o número"
                keyboardType="numeric"
                maxLength={10}
            />

            <CampoSugestao rotulo="Propriedade" erro={erros.propriedade} valor={endereco.propriedade} onChange={(value) => handleChange('propriedade', value)} placeholder="Digite a propriedade" campoApi="nomeDaPropriedade" campoLocal="endereco.propriedade" dica="Nome do sítio ou fazenda" />

            <Input
                label="Complemento"
                value={endereco.complemento}
                onChangeText={(value) => handleChange('complemento', value)}
                placeholder="Digite o complemento"
            />
        </View>
    );
};

const styles = StyleSheet.create({
    campoCep: { width: '100%', gap: 4 },
    status: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
    statusTexto: { fontSize: 15, color: cores.texto, flexShrink: 1 },
    // Token "aviso": contraste 5,6:1 no tema claro e 12,5:1 no escuro (AA).
    statusAviso: { color: cores.aviso, fontWeight: '600' },
});

export default FormEndereco;

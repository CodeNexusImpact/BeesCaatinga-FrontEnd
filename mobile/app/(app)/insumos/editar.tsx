import Botao from '@/components/formulario/botao';
import Input from '@/components/formulario/input';
import CampoSugestao from '@/components/formulario/campoSugestao';
import { registrarHistorico } from '@/utils/sugestoes';
import Selector from '@/components/formulario/selector';
import ModalSucesso from '@/components/notificacao/modalSucesso';
import cores from '@/constants/cores';
import layout from '@/constants/layout';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import React, { useState, useEffect } from 'react';
import { ScrollView, StyleSheet, View, Text, ActivityIndicator } from 'react-native';
import { buscarInsumoPorId, atualizarInsumo } from '@/services/insumoService';
import { maskDate } from '@/utils/masks';
import { useAuth } from '@/hooks/useAuth';
import Checkbox from 'expo-checkbox';
import { voltar } from '@/utils/navegacao';
import { alerta } from '@/utils/alerta';

const isoParaBr = (iso?: string | null) => {
    if (!iso) return '';
    const [a, m, d] = iso.split('-');
    return d && m && a ? `${d}/${m}/${a}` : iso;
};

// T-017: null (ou o antigo "Não informado" gravado pelo backend) vira campo vazio na edição.
const paraEdicao = (v?: string | null) => (v && v.trim() && v.trim() !== 'Não informado' ? v : '');

export default function EditarInsumo() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const { user } = useAuth();

    // Estados de Controle
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [modalSucessoVisivel, setModalSucessoVisivel] = useState(false);

    // Estados do Formulário (Espelho do db.json)
    const [dataInsumo, setDataInsumo] = useState('');
    const [nome, setNome] = useState('');
    const [tipoInsumo, setTipoInsumo] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [unidadeMedida, setUnidadeMedida] = useState('');
    const [dataValidade, setDataValidade] = useState('');
    const [semValidade, setSemValidade] = useState(false);
    const [statusInsumo, setStatusInsumo] = useState('DISPONIVEL');
    const [observacoes, setObservacoes] = useState('');
    // Depois da 1ª tentativa de salvar, os erros acompanham o preenchimento.
    const [tentouSalvar, setTentouSalvar] = useState(false);
    const erros = {
      nome: tentouSalvar && !nome.trim() ? 'Campo obrigatório.' : undefined,
      quantidade: tentouSalvar && !quantidade ? 'Informe a quantidade.' : undefined,
      tipo: tentouSalvar && !tipoInsumo ? 'Escolha o tipo.' : undefined,
    };

    const tiposFixos = [
        { label: 'Alimentação', value: 'Alimentação' },
        { label: 'Medicamento', value: 'Medicamento' },
        { label: 'Equipamento', value: 'Equipamento' },
        { label: 'Outro', value: 'Outro' },
    ];
    // Tipo salvo fora da lista (dado antigo ou criado pela API) continua visível e selecionado.
    const tipoInsumoOptions =
        tipoInsumo && !tiposFixos.some((o) => o.value === tipoInsumo) ? [{ label: tipoInsumo, value: tipoInsumo }, ...tiposFixos] : tiposFixos;

    const unidadeMedidaOptions = [
        { label: 'Kg', value: 'KILOGRAMA' },
        { label: 'g', value: 'GRAMA' },
        { label: 'L', value: 'LITRO' },
        { label: 'mL', value: 'MILILITRO' },
        { label: 'Unidade(s)', value: 'UNIDADE' },
    ];

    const statusOptions = [
        { label: 'Disponível', value: 'DISPONIVEL' },
        { label: 'Em Uso', value: 'EM_USO' },
        { label: 'Estoque Baixo', value: 'ESTOQUE_BAIXO' },
    ];

    const userId = user?.id;
    useEffect(() => {
        if (!id || !userId) return;
        let ativo = true;
        buscarInsumoPorId(id, userId)
            .then((data) => {
                if (!ativo) return;
                setDataInsumo(isoParaBr(data.dataEntrada));
                setNome(paraEdicao(data.nome));
                setTipoInsumo(paraEdicao(data.tipo));
                setQuantidade(data.quantidade?.toString() || '');
                setUnidadeMedida(data.unidadeMedida || '');
                setDataValidade(isoParaBr(data.dataValidade));
                setSemValidade(!data.dataValidade);
                setStatusInsumo(data.statusInsumo || 'DISPONIVEL');
                setObservacoes(paraEdicao(data.observacoes));
            })
            .catch((error) => {
                if (!ativo) return;
                console.error('❌ [EDITAR INSUMO] Erro:', error);
                alerta('Erro', 'Não foi possível carregar os dados para edição.');
                voltar(router);
            })
            .finally(() => ativo && setIsLoading(false));
        return () => {
            ativo = false;
        };
    }, [id, userId, router]);

    const handleSalvar = async () => {
        if (isSaving || !user?.id) return;

        if (!nome.trim() || !quantidade || !tipoInsumo) {
            setTentouSalvar(true);
            alerta('Faltam dados', 'Preencha os campos marcados em vermelho.');
            return;
        }

        // Payload sem o campo ID (id vai apenas na URL do PUT)
        // Espelha InsumoAtualizadoDTO do backend (datas dd/MM/yyyy).
        const payload = {
            dataEntrada: dataInsumo,
            nome,
            tipo: tipoInsumo,
            quantidade: parseFloat(quantidade.replace(',', '.')),
            unidadeMedida: unidadeMedida || undefined,
            dataValidade: semValidade || !dataValidade ? undefined : dataValidade,
            statusInsumo,
            observacoes
        };

        try {
            setIsSaving(true);
            await atualizarInsumo(id!, user.id, payload);
            registrarHistorico('insumo.nome', nome);
            registrarHistorico('insumo.observacoes', observacoes);
            setModalSucessoVisivel(true);
        } catch (error) {
            console.error('❌ [EDITAR INSUMO] Erro ao salvar:', error);
            alerta('Erro', 'Ocorreu um erro ao salvar as alterações no servidor.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={cores.primaria[100]} />
            </View>
        );
    }

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
            <Stack.Screen options={{ title: 'Editar Insumo' }} />

            <Input
                label="Data de Entrada"
                value={dataInsumo}
                onChangeText={(t) => setDataInsumo(maskDate(t))}
                placeholder="dd/mm/aaaa"
                iconName="calendar"
                maxLength={10}
            />

            <View style={{ zIndex: 40 }}>
                <CampoSugestao rotulo="Nome do insumo*" valor={nome} onChange={setNome} placeholder="Ex: Cera Alveolada" campoApi="nomeInsumo" campoLocal="insumo.nome" erro={erros.nome} />
            </View>

            <View style={[styles.row, { zIndex: 30 }]}>
                <View style={styles.inputMetade}>
                  <Input
                      label="Quantidade*"
                      erro={erros.quantidade}
                      value={quantidade}
                      onChangeText={(t) => setQuantidade(t.replace(/[^0-9.,]/g, ''))}
                      keyboardType="decimal-pad"
                      placeholder="0,00"
                  />
                </View>
                <View style={styles.inputMetade}>
                    <Selector
                        label="Unidade"
                        options={unidadeMedidaOptions}
                        value={unidadeMedida}
                        onSelect={setUnidadeMedida}
                    />
                </View>
            </View>

            <View style={[styles.row, { zIndex: 20 }]}>
                <View style={styles.inputMetade}>
                    <Selector
                        label="Tipo de Insumo*"
                        erro={erros.tipo}
                        options={tipoInsumoOptions}
                        value={tipoInsumo}
                        onSelect={setTipoInsumo}
                    />
                </View>
                <View style={styles.inputMetade}>
                    <Selector
                        label="Status*"
                        options={statusOptions}
                        value={statusInsumo}
                        onSelect={setStatusInsumo}
                    />
                </View>
            </View>

            <Input
                label="Data de Validade"
                value={semValidade ? 'Não se aplica' : dataValidade}
                onChangeText={(t) => setDataValidade(maskDate(t))}
                placeholder="dd/mm/aaaa"
                iconName="calendar"
                editable={!semValidade}
                style={semValidade ? styles.inputDisabled : {}}
                maxLength={10}
            />

            <View style={styles.checkboxContainer}>
                <Checkbox
                    value={semValidade}
                    onValueChange={setSemValidade}
                    color={semValidade ? cores.primaria : undefined}
                />
                <Text style={styles.checkboxLabel}>Não se aplica / Sem validade</Text>
            </View>

            <CampoSugestao
                rotulo="Observações (opcional)"
                valor={observacoes}
                onChange={setObservacoes}
                placeholder="Detalhes adicionais..."
                campoLocal="insumo.observacoes"
                dica="Ex.: fornecedor, lote do fabricante, onde está guardado."
                multiline
            />

            <Botao
                title={isSaving ? "Salvando..." : "Salvar Alterações"}
                onPress={handleSalvar}
                cor="primaria"
                style={styles.button}
            />

            <Botao
                title="Cancelar"
                onPress={() => voltar(router)}
                cor="secundaria"
                style={styles.buttonCancel}
            />

            <ModalSucesso
                visivel={modalSucessoVisivel}
                mensagem="Insumo atualizado com sucesso!"
                aoFechar={() => {
                    setModalSucessoVisivel(false);
                    voltar(router);
                }}
            />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: cores.fundo },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    contentContainer: { padding: layout.espacamento.amigavel, gap: layout.espacamento.colega, paddingBottom: 50 },
    // flexWrap: empilha os campos em telas estreitas (celular)
    row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: layout.espacamento.amigavel },
    inputMetade: { flexGrow: 1, flexBasis: 240 },
    textArea: { minHeight: 100, textAlignVertical: 'top' },
    inputDisabled: { backgroundColor: cores.superficieAlternativa },
    checkboxContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -8 },
    checkboxLabel: { fontSize: 14, color: cores.texto },
    button: { marginTop: layout.espacamento.social },
    buttonCancel: { marginTop: layout.espacamento.amigavel }
});

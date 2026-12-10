import React, { useState, useEffect, useCallback } from 'react';
// Importe o React Native como um objeto completo
import * as RN from 'react-native';
import * as Location from 'expo-location';
const {
    ScrollView,
    StyleSheet,
    View,
    Text,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator } = RN;

import { Stack, useRouter, useFocusEffect } from 'expo-router';

// Componentes internos
import Botao from '@/components/formulario/botao';
import Input from '@/components/formulario/input';
import CampoSugestao from '@/components/formulario/campoSugestao';
import { registrarHistorico } from '@/utils/sugestoes';
import Selector from '@/components/formulario/selector';
import Subtexto from '@/components/subTexto';
import { useAuth } from '@/hooks/useAuth';
import { listarApiariosPorProdutor } from '@/services/apiarioService';
import { apiarioAtivo } from '@/services/situacao';
import { cadastrarColmeia } from '@/services/colmeiaService';

// Constantes
import cores from '@/constants/cores';
import layout from '@/constants/layout';
import { voltar } from '@/utils/navegacao';
import { alerta, alertaSalvo, idDoSeletor } from '@/utils/alerta';
import { mensagemDeErro } from '@/utils/erros';

export default function Cadastrar() {
    const router = useRouter();
    const { user } = useAuth();
    const userId = user?.id;

    const [identificador, setIdentificador] = useState('');
    const [coordenadas, setCoordenadas] = useState<{ latitude: number; longitude: number } | null>(null);
    const [detalhesDaLocalizacao, setDetalhesDaLocalizacao] = useState('');
    const [apiario, setApiario] = useState('');
    const [tipo, setTipo] = useState('');
    const [observacoes, setObservacoes] = useState('');
    const [loading, setLoading] = useState(false);
    const [foto, setFoto] = useState(''); // Armazena a URL da imagem upada
    // Depois da 1ª tentativa de salvar, os erros acompanham o preenchimento.
    const [tentouSalvar, setTentouSalvar] = useState(false);
    const erros = {
        identificador: tentouSalvar && !identificador.trim() ? 'Campo obrigatório.' : undefined,
        apiario: tentouSalvar && !apiario ? 'Escolha o apiário.' : undefined,
        tipo: tentouSalvar && !tipo ? 'Escolha o tipo.' : undefined,
        local: tentouSalvar && !coordenadas ? 'Registre a localização ("Usar localização atual").' : undefined,
    };

    // Opções dinâmicas
    const [apiarioOptions, setApiarioOptions] = useState<{label: string, value: string}[]>([]);

    /**
     * Busca dinâmica de Apiários com useFocusEffect para garantir dados atualizados
     */
    const carregarApiarios = useCallback(async () => {
        if (!userId) return;
        try {
            const data = await listarApiariosPorProdutor(userId);
            if (Array.isArray(data)) {
                // Apiário inativo não recebe novas colmeias (D-001).
                const options = data.filter(apiarioAtivo).map(a => ({ 
                    label: a.nome || `Apiário ${a.id}`, 
                    value: a.id.toString() 
                }));
                setApiarioOptions(options);
            }
        } catch (e) {
            console.error('Erro ao buscar apiários para o select:', e);
        }
    }, [userId]);

    useFocusEffect(
        useCallback(() => {
            carregarApiarios();
        }, [carregarApiarios])
    );

    const handleSubmit = async () => {
        if (!identificador.trim() || !apiario || !tipo || !coordenadas || !userId) {
            setTentouSalvar(true);
            alerta('Faltam dados', 'Preencha os campos marcados em vermelho.');
            return;
        }

        setLoading(true);
        try {
            const payload = {
                identificador,
                apiario_id: idDoSeletor(apiario),
                tipo: tipo.toUpperCase(),
                ativa: true, // nasce ativa; inativar é pela tela de edição (D-001)
                observacoes,
                latitude: coordenadas.latitude,
                longitude: coordenadas.longitude,
                detalhesDaLocalizacao,
                caminhoDaFoto: foto || undefined
            };

            const salvo = await cadastrarColmeia(userId, apiario, payload, apiarioOptions.find((a: any) => a.value === apiario)?.label);
            registrarHistorico('colmeia.localizacao', detalhesDaLocalizacao);
            registrarHistorico('colmeia.observacoes', observacoes);
            alertaSalvo(salvo, 'Colmeia cadastrada com sucesso!');
            voltar(router);
        } catch (error) {
            console.error('Erro ao cadastrar colmeia:', error);
            alerta('Não foi possível cadastrar', mensagemDeErro(error, 'Não foi possível cadastrar a colmeia.'));
        } finally {
            setLoading(false);
        }
    };

    const usarLocalizacaoAtual = async () => {
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                alerta('Permissão negada', 'Não foi possível acessar a localização.');
                return;
            }
            const pos = await Location.getCurrentPositionAsync({});
            setCoordenadas({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        } catch {
            alerta('Erro', 'Não foi possível obter a localização atual.');
        }
    };


    const tipoOptions = [
        { label: 'Madeira', value: 'madeira' },
        { label: 'Concreto', value: 'concreto' },
        { label: 'Poliestireno', value: 'poliestireno' },
    ];

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1 }}
        >
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.contentContainer}
                nestedScrollEnabled={true}
                keyboardShouldPersistTaps="handled"
            >
                <Stack.Screen options={{ title: 'Cadastrar Colmeia' }} />

                {/* SEÇÃO DADOS */}
                <View style={[styles.secao, { zIndex: 100 }]}>
                    <Subtexto>Dados</Subtexto>

                    <Input
                        label="Identificador:"
                        placeholder="Identificador da Colmeia"
                        value={identificador}
                        onChangeText={setIdentificador}
                        iconName="tag"
                        erro={erros.identificador}
                    />


                    <View style={{ zIndex: 30 }}>
                        <Selector
                            label="Apiário:"
                            options={apiarioOptions}
                            onSelect={setApiario}
                            placeholder="Selecione o Apiário"
                            iconName="home"
                            value={apiario}
                            erro={erros.apiario}
                        />
                    </View>

                    <View style={{ zIndex: 20 }}>
                        <Selector
                            label="Tipo:"
                            options={tipoOptions}
                            onSelect={setTipo}
                            placeholder="Selecione o tipo"
                            iconName="beehiveOutline"
                            value={tipo}
                            erro={erros.tipo}
                        />
                    </View>

                </View>

                {/* SEÇÃO LOCALIZAÇÃO */}
                <View style={[styles.secao, { zIndex: 1, marginTop: 10 }]}>
                    <Subtexto>Localização</Subtexto>
                    <Text style={{ color: erros.local ? cores.perigo : cores.texto, fontWeight: erros.local ? '600' : 'normal' }} accessibilityLiveRegion="polite">
                        {coordenadas
                            ? `Localização: ${coordenadas.latitude.toFixed(5)}, ${coordenadas.longitude.toFixed(5)}`
                            : erros.local ?? 'Localização não registrada'}
                    </Text>
                    <Botao title="📍 Usar localização atual" onPress={usarLocalizacaoAtual} cor="secundaria" />
                    <CampoSugestao
                        rotulo="Detalhes da localização"
                        placeholder="Ex.: perto do açude"
                        valor={detalhesDaLocalizacao}
                        onChange={setDetalhesDaLocalizacao}
                        campoLocal="colmeia.localizacao"
                    />
                </View>

                {/* SEÇÃO DADOS ADICIONAIS */}
                <View style={[styles.secao, { zIndex: 0 }]}>
                    <Subtexto>Dados Adicionais</Subtexto>
                    <View style={[styles.secao, { width: '100%' }]}>
                    <Input
                        label='Foto da colmeia (opcional)'
                        useImagePicker={true}
                        onImagePicked={(uri) => {
                            setFoto(uri || '');
                        }}
                    />
                    <CampoSugestao
                        rotulo="Observações"
                        placeholder="O que vale anotar sobre a colmeia?"
                        valor={observacoes}
                        onChange={setObservacoes}
                        campoLocal="colmeia.observacoes"
                        multiline
                    />
                    </View>
                </View>

                <Botao title="Cadastrar ↗" onPress={handleSubmit} cor="primaria" style={styles.buttonFinal} />
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: cores.fundo },
    contentContainer: {
        padding: layout.espacamento.amigavel,
        gap: layout.espacamento.colega,
        flexGrow: 1
    },
    secao: { gap: layout.espacamento.amigavel },
    mapaPlaceholder: {
        height: 220,
        backgroundColor: cores.bordaSuave,
        borderRadius: layout.borderRadius.r25,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: cores.cores.base[20]
    },
    inputObservacoes: { minHeight: 80, textAlignVertical: 'top' },
    buttonFinal: { marginTop: layout.espacamento.social, marginBottom: 20 },
});
import React, { useState, useCallback } from 'react';
import { View, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter, Stack, useFocusEffect } from 'expo-router';
import GenericCard, { CardField } from '@/components/genericCard';
import ModalConfirmacao from '@/components/notificacao/modalConfirmacao';
import ModalSucesso from '@/components/notificacao/modalSucesso';
import Subtexto from '@/components/subTexto';
import cores from '@/constants/cores';
import layout from '@/constants/layout';
import { buscarInsumoPorId, deletarInsumo, Insumo, textoOuNaoInformado } from '@/services/insumoService';
import { useAuth } from '@/hooks/useAuth';
import { voltar } from '@/utils/navegacao';
import { alerta } from '@/utils/alerta';
import { isoParaBr } from '@/utils/datas';
import { rotuloEnum } from '@/components/graficos';

export default function InsumoDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [insumo, setInsumo] = useState<Insumo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [modalConfirmacaoVisivel, setModalConfirmacaoVisivel] = useState(false);
  const [modalSucessoVisivel, setModalSucessoVisivel] = useState(false);

  /**
   * Busca detalhada do item via ID real.
   */
  const carregarInsumo = useCallback(async () => {
    if (!id || !user?.id) return;
    try {
      setIsLoading(true);
      const data = await buscarInsumoPorId(id, user.id);
      setInsumo(data);
    } catch (error) {
      console.error('❌ [DETALHE INSUMO] Erro ao carregar:', error);
      alerta('Erro', 'Não foi possível carregar os detalhes do registro.');
      voltar(router);
    } finally {
      setIsLoading(false);
    }
  }, [id, user?.id]);

  useFocusEffect(
    useCallback(() => {
      carregarInsumo();
    }, [carregarInsumo])
  );

  const handleEdit = () => {
    router.push({ pathname: '/insumos/editar', params: { id } });
  };

  const handleDelete = () => {
    setModalConfirmacaoVisivel(true);
  };

  const confirmarExclusao = async () => {
    if (!id || !user?.id) return;
    try {
      await deletarInsumo(id, user.id);
      setModalConfirmacaoVisivel(false);
      setModalSucessoVisivel(true);
    } catch (error) {
      console.error('❌ [DETALHE INSUMO] Erro ao excluir:', error);
      alerta('Erro', 'Ocorreu um erro ao excluir o registro do banco.');
    }
  };

  const getStatusColor = (status?: string) => {
    if (!status) return cores.texto;
    if (status === 'DISPONIVEL') return cores.sucesso;
    if (status === 'ESTOQUE_BAIXO') return cores.perigo;
    if (status === 'EM_USO') return cores.info;
    return cores.texto;
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={cores.primaria[100]} />
      </View>
    );
  }

  if (!insumo) return null;

  /**
   * MAPEAMENTO DE CHAVES REAIS (db.json)
   * dataInsumo, nome, tipoInsumo, quantidade, unidadeMedida, dataValidade, observacoes
   */
  const fields: CardField[] = [
    { label: 'Data de Entrada', value: isoParaBr(insumo.dataEntrada) || '—' },
    { label: 'Nome do Insumo', value: textoOuNaoInformado(insumo.nome) },
    { label: 'Tipo do Insumo', value: textoOuNaoInformado(insumo.tipo) },
    {
      label: 'Quantidade em Estoque',
      value: `${Number(insumo.quantidade ?? 0).toLocaleString('pt-BR')} ${insumo.unidadeMedida ? rotuloEnum(insumo.unidadeMedida) : ''}`.trim()
    },
    { label: 'Validade', value: isoParaBr(insumo.dataValidade) || 'Não se aplica' },
    {
      label: 'Status Atual',
      value: rotuloEnum(insumo.statusInsumo || 'DISPONIVEL'),
      valueStyle: { color: getStatusColor(insumo.statusInsumo), fontWeight: 'bold' },
    },
    { label: 'Observações', value: insumo.observacoes?.trim() ? insumo.observacoes : '—' },
  ];

  return (
    <ScrollView style={styles.container}>
      <Stack.Screen options={{ title: 'Detalhes do Insumo' }} />

      <View style={styles.content}>
        <Subtexto style={styles.titulo}>Informações do Registro</Subtexto>

        <GenericCard
          id={insumo.id}
          fields={fields}
          actions={[
            { iconName: 'edit', onPress: handleEdit },
            { iconName: 'delete', onPress: handleDelete },
          ]}
        />
      </View>

      <ModalConfirmacao
        visivel={modalConfirmacaoVisivel}
        titulo="Deseja mesmo apagar este insumo?"
        mensagem="Entenda que esta ação não poderá ser desfeita no banco de dados."
        aoConfirmar={confirmarExclusao}
        aoCancelar={() => setModalConfirmacaoVisivel(false)}
        aoFechar={() => setModalConfirmacaoVisivel(false)}
      />

      <ModalSucesso
        visivel={modalSucessoVisivel}
        mensagem="Registro excluído com sucesso!"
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
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: layout.espacamento.amigavel },
  titulo: { fontSize: 18, fontWeight: 'bold', marginBottom: layout.espacamento.amigavel, color: cores.texto },
});

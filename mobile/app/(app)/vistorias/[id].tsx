import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Stack, useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import cores from '@/constants/cores';
import layout from '@/constants/layout';
import Botao from '@/components/formulario/botao';
import { getVistoriaById, deletarVistoria } from '@/services/vistoriaService';
import { useAuth } from '@/hooks/useAuth';
import ModalConfirmacao from '@/components/notificacao/modalConfirmacao';
import { voltar } from '@/utils/navegacao';
import { alerta } from '@/utils/alerta';
import { mensagemDeErro } from '@/utils/erros';
import { isoParaBr } from '@/utils/datas';
import { EstadoVazio, rotuloEnum } from '@/components/graficos';

type Vistoria = Awaited<ReturnType<typeof getVistoriaById>>;

export default function DetalhesVistoria() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const [vistoria, setVistoria] = useState<Vistoria | null>(null);
  const [loading, setLoading] = useState(true);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [modalConfirmacaoVisivel, setModalConfirmacaoVisivel] = useState(false);

  const produtorId = user?.id;

  const carregarVistoria = useCallback(async () => {
    if (id) {
      const vistoriaId = Array.isArray(id) ? id[0] : id;

      // Trava de segurança imediata: Impede que rotas reservadas sejam tratadas como ID
      if (!vistoriaId || ['dashboard', 'cadastrar', 'listar', 'tabela'].includes(vistoriaId)) {
        return;
      }

      try {
        setLoading(true);
        if (!produtorId) return;
        const dados = await getVistoriaById(produtorId, vistoriaId);
        setVistoria(dados);
        // A API não tem GET por id: id inexistente volta como null (não é exceção).
        setNaoEncontrada(!dados);
      } catch (error) {
        console.error('Erro ao carregar detalhes:', error);
        setNaoEncontrada(true);
        alerta('Erro', mensagemDeErro(error, 'Não foi possível carregar a vistoria.'));
      } finally {
        setLoading(false);
      }
    }
  }, [id, produtorId]);

  useFocusEffect(
    useCallback(() => {
      carregarVistoria();
    }, [carregarVistoria])
  );

  const handleEdit = () => {
    router.push(`/vistorias/editar?id=${id}`);
  };

  const handleDelete = async () => {
    setModalConfirmacaoVisivel(true);
  };

  const confirmarExclusao = async () => {
    if (id && vistoria) {
      try {
        const vistoriaId = Array.isArray(id) ? id[0] : id;
        if (!user?.id) return;
        await deletarVistoria(vistoriaId, user.id);
        router.push('/vistorias/listar');
      } catch (error) {
        console.error('Erro ao excluir:', error);
        alerta('Erro', mensagemDeErro(error, 'Não foi possível excluir a vistoria.'));
      }
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={cores.primaria} />
      </View>
    );
  }

  if (!vistoria) {
    return (
      <View style={[styles.container, styles.contentContainer]}>
        <Stack.Screen options={{ title: 'Detalhes da Vistoria' }} />
        {naoEncontrada && (
          <EstadoVazio
            mensagem="Vistoria não encontrada. Ela pode ter sido apagada."
            icone="lupa"
            acao={{ titulo: 'Voltar', onPress: () => voltar(router) }}
          />
        )}
      </View>
    );
  }

  const listaRotulos = (l?: string[]) => (l && l.length ? l.map(rotuloEnum).join(', ') : 'Nenhuma');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <Stack.Screen options={{ title: 'Detalhes da Vistoria' }} />
      
      <View style={styles.card}>
        <Text style={styles.label}>Data:</Text>
        <Text style={styles.value}>{isoParaBr(vistoria.dataVistoria)}</Text>

        <Text style={styles.label}>Condição:</Text>
        <Text style={[styles.value, { color: (vistoria.condicao?.toLowerCase() === 'saudavel' || vistoria.condicao?.toLowerCase() === 'excelente') ? cores.sucesso : cores.aviso }]}>
            {rotuloEnum(vistoria.condicao)}
        </Text>

        <Text style={styles.label}>Pragas Identificadas:</Text>
        <Text style={styles.value}>
            {listaRotulos(vistoria.pragasIdentificadas)}
        </Text>

        <Text style={styles.label}>Perdas Registradas:</Text>
        <Text style={styles.value}>
            {listaRotulos(vistoria.perdasIdentificadas)}
        </Text>

        <Text style={styles.label}>Apiário:</Text>
        <Text style={styles.value}>{vistoria.nomeApiario || (vistoria.apiarioId ? `Nº ${vistoria.apiarioId}` : 'Não informado')}</Text>

        <Text style={styles.label}>Colmeia:</Text>
        <Text style={styles.value}>{vistoria.nomeColmeia || (vistoria.colmeiaId ? `Nº ${vistoria.colmeiaId}` : 'Não informada')}</Text>

        <Text style={styles.label}>Observações:</Text>
        <Text style={styles.value}>{vistoria.observacoes || 'Nenhuma'}</Text>
      </View>

      <View style={styles.acoes}>
        <Botao title="Editar" onPress={handleEdit} cor="secundaria" iconName="edit" />
        <Botao title="Excluir" onPress={handleDelete} cor="terciaria" iconName="delete" />
      </View>

      <ModalConfirmacao
        visivel={modalConfirmacaoVisivel}
        titulo="Apagar Vistoria?"
        mensagem="Tem certeza que deseja remover este registro?"
        aoConfirmar={confirmarExclusao}
        aoCancelar={() => setModalConfirmacaoVisivel(false)}
        aoFechar={() => setModalConfirmacaoVisivel(false)}
      />
    </ScrollView>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: cores.fundo },
  contentContainer: { padding: layout.espacamento.amigavel, gap: layout.espacamento.colega },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: {
    backgroundColor: cores.branco,
    padding: layout.espacamento.amigavel,
    borderRadius: layout.borderRadius.r25,
    borderWidth: 1,
    borderColor: cores.cores.base[20],
  },
  label: { fontSize: 14, color: cores.placeholder, marginBottom: 4 },
  value: { fontSize: 16, color: cores.texto, marginBottom: 16, fontWeight: '500' },
  acoes: { gap: layout.espacamento.amigavel, marginTop: 20 }
});


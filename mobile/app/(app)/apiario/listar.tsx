import React, { useMemo, useState } from 'react';
import { EstadoVazio } from '@/components/graficos';
import { View, StyleSheet, ScrollView, Text, ActivityIndicator, useWindowDimensions, FlatList } from 'react-native';
import { Stack, useRouter } from 'expo-router';

import cores from '@/constants/cores';
import layout from '@/constants/layout';
import Subtexto from '@/components/subTexto';
import Botao from '@/components/formulario/botao';
import Mapa from '@/components/mapa/mapa';
import ApiarioList from '@/components/apiario/apiarioList';

import { useApiarios } from '@/hooks/useApiarios';
import type { LocalizacaoMapa } from '@/types/mapa/mapaLocalizacao';
import { apiarioAtivo } from '@/services/situacao';
import { FiltroInativos } from '@/components/apiario/situacao';


export default function Index() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const largo = width > 600;
  const alturaMapa = 320; // o mapa web tem altura mínima de 320 px

  const { apiarios, loading } = useApiarios();
  // D-001: por padrão só os ativos; "Mostrar inativos" inclui os inativados (com selo).
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const inativos = (apiarios ?? []).filter((a) => !apiarioAtivo(a)).length;
  const visiveis = useMemo(() => (apiarios ?? []).filter((a) => mostrarInativos || apiarioAtivo(a)), [apiarios, mostrarInativos]);

  // Marcadores dos apiários com coordenadas registradas.
  const localizacoes = useMemo<LocalizacaoMapa[]>(
    () =>
      visiveis
        .filter((a) => Number(a.latitude) || Number(a.longitude))
        .map((a) => ({
          id: a.id,
          latitude: Number(a.latitude),
          longitude: Number(a.longitude),
          nome: a.nome,
          descricao: [a.cidade, a.estado].filter(Boolean).join(' - '),
          tipo: 'apiario',
        })),
    [visiveis],
  );
  const regiao = localizacoes.length
    ? { latitude: localizacoes[0].latitude, longitude: localizacoes[0].longitude, latitudeDelta: 0.2, longitudeDelta: 0.2 }
    : undefined;

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#0000ff" />
        <Text>Carregando Apiários...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Meus Apiários' }} />
      <Subtexto style={styles.subtexto}>Apiários</Subtexto>

      {/* Mapa com altura limitada para a lista ficar visível (no celular, 320 px). */}
      <View style={{
        flex: 1,
        flexDirection: largo ? 'row' : 'column',
        padding: layout.espacamento.amigavel,
        gap: layout.espacamento.colega,
      }}>
        <View style={largo ? { flex: 1 } : { width: '100%', height: alturaMapa }}>
          <Mapa localizacoes={localizacoes} regiaoPadrao={regiao} style={{ aspectRatio: undefined, height: '100%' }} />
        </View>
        <View style={{ flex: 1, width: largo ? undefined : '100%', minHeight: 0 }}>
          {inativos > 0 && <FiltroInativos valor={mostrarInativos} onChange={setMostrarInativos} quantidade={inativos} />}
          <FlatList
            data={visiveis}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <ApiarioList apiario={item} mostrarInativos={mostrarInativos} />
            )}
            ListEmptyComponent={() =>
              inativos > 0 ? (
                <EstadoVazio mensagem="Todos os apiários estão inativos. Marque “Mostrar inativos” para vê-los." />
              ) : (
                <EstadoVazio mensagem="Nenhum apiário cadastrado ainda." acao={{ titulo: 'Cadastrar primeiro apiário', onPress: () => router.push('/apiario/cadastrar') }} />
              )
            }
          />
        </View>

      </View>

    </View>
  );
}



const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: cores.fundo,
    height: '100%',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 30,
    color: cores.textoSecundario
  },
  subtexto: {
    fontSize: 16,
    color: cores.cores.base[80],
    textAlign: 'center',
    paddingHorizontal: layout.espacamento.amigavel,
    paddingTop: layout.espacamento.amigavel,
    paddingBottom: layout.espacamento.colega,
    fontWeight: '600',
  },
});
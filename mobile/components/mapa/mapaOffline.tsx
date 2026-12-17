import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OfflineManager, type OfflinePack } from '@maplibre/maplibre-react-native';
import Botao from '@/components/formulario/botao';
import cores from '@/constants/cores';
import type { LocalizacaoMapa } from '@/types/mapa/mapaLocalizacao';
import { alerta } from '@/utils/alerta';
import { ESTILO_MAPA, ZOOM_MIN_OFFLINE, contarTiles, limitesDosPontos, zoomMaximoPermitido } from './estiloMapa';

const NOME_PACOTE = 'apiarios';

interface Props {
  /** Pontos que o mapa offline deve cobrir (normalmente os apiários). */
  pontos: LocalizacaoMapa[];
}

async function lerPacoteSalvo(): Promise<{ pacote: OfflinePack; tamanho: number; progresso: number | null } | null> {
  try {
    const packs = await OfflineManager.getPacks();
    const pacote = packs.find((p) => p.metadata?.nome === NOME_PACOTE);
    if (!pacote) return null;
    const st = await pacote.status();
    return { pacote, tamanho: st.completedResourceSize, progresso: st.state === 'complete' ? null : st.percentage };
  } catch (e) {
    console.warn('Mapa offline indisponível:', e);
    return null;
  }
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/**
 * Baixa o mapa da região dos apiários para usar sem internet (Android/iOS).
 * Respeita o limite do OpenFreeMap: até 3.000 tiles por download, iniciado pela pessoa.
 */
export default function MapaOffline({ pontos }: Props) {
  const [pacote, setPacote] = useState<OfflinePack | null>(null);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [tamanho, setTamanho] = useState<number>(0);

  useEffect(() => {
    let ativo = true;
    lerPacoteSalvo().then((r) => {
      if (!ativo || !r) return;
      setPacote(r.pacote);
      setTamanho(r.tamanho);
      setProgresso(r.progresso);
    });
    return () => {
      ativo = false;
    };
  }, []);

  const baixar = async () => {
    const limites = limitesDosPontos(pontos);
    if (!limites) {
      alerta('Sem apiários no mapa', 'Cadastre a localização de pelo menos um apiário para baixar o mapa da região.');
      return;
    }
    const zoomMax = zoomMaximoPermitido(limites);
    if (zoomMax === null) {
      alerta('Região muito grande', 'Os apiários estão muito espalhados para um único download. Fale com o suporte.');
      return;
    }
    try {
      if (pacote) await OfflineManager.deletePack(pacote.id);
      setProgresso(0);
      const novo = await OfflineManager.createPack(
        { mapStyle: ESTILO_MAPA, bounds: limites, minZoom: ZOOM_MIN_OFFLINE, maxZoom: zoomMax, metadata: { nome: NOME_PACOTE, tiles: contarTiles(limites, ZOOM_MIN_OFFLINE, zoomMax) } },
        (_pack, st) => {
          setTamanho(st.completedResourceSize);
          if (st.state === 'complete') {
            setProgresso(null);
            alerta('Mapa salvo', `O mapa da região dos seus apiários já funciona sem internet (${mb(st.completedResourceSize)}).`);
          } else {
            setProgresso(st.percentage);
          }
        },
        (_pack, erro) => {
          setProgresso(null);
          alerta('Erro ao baixar', `Não foi possível baixar o mapa agora. Tente de novo com internet. (${erro.message})`);
        },
      );
      setPacote(novo);
    } catch (e) {
      setProgresso(null);
      alerta('Erro ao baixar', String(e));
    }
  };

  const apagar = async () => {
    if (!pacote) return;
    await OfflineManager.deletePack(pacote.id);
    setPacote(null);
    setTamanho(0);
    setProgresso(null);
  };

  const baixando = progresso !== null;

  return (
    <View style={styles.card}>
      <Text style={styles.titulo}>Mapa sem internet</Text>
      <Text style={styles.texto}>
        {baixando
          ? `Baixando... ${Math.round(progresso ?? 0)}%`
          : pacote
            ? `Mapa da região dos apiários salvo no celular (${mb(tamanho)}).`
            : 'Baixe o mapa da região dos seus apiários para ver no campo, mesmo sem sinal.'}
      </Text>
      {!baixando && (
        <Botao title={pacote ? 'Atualizar mapa salvo' : 'Baixar mapa da região'} iconName="sync" onPress={baixar} cor="primaria" />
      )}
      {!baixando && pacote && <Botao title="Apagar mapa salvo" iconName="delete" onPress={apagar} cor="branca" />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: cores.branco, borderRadius: 16, padding: 16, gap: 10, elevation: 2, boxShadow: '0px 2px 4px rgba(0,0,0,0.12)' },
  titulo: { fontSize: 16, fontWeight: 'bold', color: cores.texto },
  texto: { fontSize: 14, color: cores.textoSecundario },
});

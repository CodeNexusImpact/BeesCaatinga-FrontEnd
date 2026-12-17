import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { Camera, Map, Marker, UserLocation, type CameraRef, type InitialViewState } from '@maplibre/maplibre-react-native';
import cores from '@/constants/cores';
import { LocalizacaoMapa, RegiaoDeMapa } from '@/types/mapa/mapaLocalizacao';
import { COR_TIPO, REGIAO_PADRAO } from './mapaComum';
import { ESTILO_MAPA, limitesDosPontos } from './estiloMapa';

interface MapaProps {
  localizacoes?: LocalizacaoMapa[];
  regiaoPadrao?: RegiaoDeMapa;
  permiteEdicao?: boolean;
  pontoSelecionado?: { latitude: number; longitude: number } | null;
  onMarkerPress?: (localizacao: LocalizacaoMapa) => void;
  onMapPress?: (latitude: number, longitude: number) => void;
  onMapClick?: (latitude: number, longitude: number) => void;
  style?: any;
}

/**
 * Mapa nativo (Android/iOS) com MapLibre + OpenStreetMap (via OpenFreeMap).
 * Precisa de development build ou APK (não roda no Expo Go). Na web, ver mapa.web.tsx.
 */
export default function Mapa({
  localizacoes = [],
  regiaoPadrao = REGIAO_PADRAO,
  permiteEdicao = false,
  pontoSelecionado = null,
  onMarkerPress,
  onMapPress,
  onMapClick,
  style,
}: MapaProps) {
  const camera = useRef<CameraRef>(null);
  const [inicio, setInicio] = useState<InitialViewState | null>(null);
  const [comPermissao, setComPermissao] = useState(false);
  const [escolhido, setEscolhido] = useState<LocalizacaoMapa | null>(null);
  const limites = useMemo(() => limitesDosPontos(localizacoes, 0.01), [localizacoes]);

  // Posição inicial: pontos cadastrados > ponto escolhido > localização da pessoa > região padrão.
  useEffect(() => {
    let ativo = true;
    (async () => {
      let posicao: [number, number] | null = null;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          if (ativo) setComPermissao(true);
          const atual = await Location.getLastKnownPositionAsync();
          if (atual) posicao = [atual.coords.longitude, atual.coords.latitude];
        }
      } catch {
        // sem GPS: segue com a região padrão
      }
      if (!ativo) return;
      if (limites) setInicio({ bounds: limites });
      else if (pontoSelecionado) setInicio({ center: [pontoSelecionado.longitude, pontoSelecionado.latitude], zoom: 14 });
      else if (posicao) setInicio({ center: posicao, zoom: 12 });
      else setInicio({ center: [regiaoPadrao.longitude, regiaoPadrao.latitude], zoom: 9 });
    })();
    return () => {
      ativo = false;
    };
    // só na montagem; mudanças posteriores são tratadas pelos efeitos abaixo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enquadra os pontos quando a lista muda (filtros de camada, recarga).
  useEffect(() => {
    if (inicio && limites) camera.current?.fitBounds(limites, { padding: { top: 40, bottom: 40, left: 40, right: 40 }, duration: 400 });
  }, [inicio, limites]);

  if (!inicio) {
    return (
      <View style={[styles.container, styles.centro, style]}>
        <ActivityIndicator size="large" color={cores.primaria} />
      </View>
    );
  }

  return (
    <View style={[styles.container, style]} testID="mapa">
      <Map
        style={styles.mapa}
        mapStyle={ESTILO_MAPA}
        logo={false}
        attribution
        attributionPosition={{ bottom: 4, right: 4 }}
        touchRotate={false}
        touchPitch={false}
        onPress={(e) => {
          setEscolhido(null);
          if (!permiteEdicao) return;
          const [longitude, latitude] = e.nativeEvent.lngLat;
          onMapPress?.(latitude, longitude);
          onMapClick?.(latitude, longitude);
        }}
      >
        <Camera ref={camera} initialViewState={inicio} />
        {comPermissao && <UserLocation />}

        {localizacoes.map((loc) => (
          <Marker
            key={`${loc.tipo}-${loc.id}`}
            id={`${loc.tipo}-${loc.id}`}
            lngLat={[loc.longitude, loc.latitude]}
            anchor="bottom"
            onPress={() => {
              setEscolhido(loc);
              onMarkerPress?.(loc);
            }}
          >
            <View style={[styles.pino, { backgroundColor: COR_TIPO[loc.tipo] ?? '#666' }]} accessibilityLabel={loc.nome}>
              <Text style={styles.pinoTexto}>{loc.tipo.charAt(0).toUpperCase()}</Text>
            </View>
          </Marker>
        ))}

        {pontoSelecionado && (
          <Marker id="ponto-escolhido" lngLat={[pontoSelecionado.longitude, pontoSelecionado.latitude]} anchor="bottom">
            <View style={[styles.pino, styles.pinoEscolhido]} accessibilityLabel="Local escolhido" />
          </Marker>
        )}
      </Map>

      {escolhido && (
        <View style={styles.info} pointerEvents="none">
          <Text style={styles.infoTitulo}>{escolhido.nome}</Text>
          {!!escolhido.descricao && <Text style={styles.infoTexto}>{escolhido.descricao}</Text>}
          <Text style={styles.infoTexto}>{`${escolhido.latitude.toFixed(5)}, ${escolhido.longitude.toFixed(5)}`}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    aspectRatio: 1 / 1,
    borderColor: cores.primaria,
    borderWidth: 2,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: cores.superficieAlternativa,
  },
  centro: { justifyContent: 'center', alignItems: 'center' },
  mapa: { flex: 1 },
  pino: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderBottomRightRadius: 0,
    transform: [{ rotate: '45deg' }],
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  pinoEscolhido: { backgroundColor: '#C62828', width: 26, height: 26 },
  pinoTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 12, transform: [{ rotate: '-45deg' }] },
  info: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: 8,
    backgroundColor: cores.superficie,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: cores.borda,
  },
  infoTitulo: { fontWeight: 'bold', fontSize: 15, color: cores.texto },
  infoTexto: { fontSize: 13, color: cores.textoSecundario },
});

import type { LocalizacaoMapa } from '@/types/mapa/mapaLocalizacao';

/**
 * Mapa base do app no Android/iOS: estilo vetorial do OpenFreeMap (dados do OpenStreetMap).
 * Serviço gratuito, sem chave e sem cota; permite download de regiões para uso offline
 * (até 3.000 tiles e 50 MB por download, iniciado pela pessoa). Termos: https://openfreemap.org/tos/
 *
 * Não use tile.openstreetmap.org em app: a política do OSM proíbe esse uso.
 * Para trocar de provedor (MapTiler, Stadia, Protomaps próprio), basta trocar esta URL.
 */
export const ESTILO_MAPA = process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';

/** Limites do OpenFreeMap para cada download offline. */
export const LIMITE_TILES_OFFLINE = 3000;
export const ZOOM_MIN_OFFLINE = 8;
export const ZOOM_MAX_OFFLINE = 15;

/** [oeste, sul, leste, norte] */
export type Limites = [number, number, number, number];

/** Retângulo que cobre os pontos, com margem em graus (~5 km por padrão). */
export function limitesDosPontos(pontos: Pick<LocalizacaoMapa, 'latitude' | 'longitude'>[], margem = 0.05): Limites | null {
  const validos = pontos.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  if (validos.length === 0) return null;
  const lats = validos.map((p) => p.latitude);
  const lngs = validos.map((p) => p.longitude);
  return [Math.min(...lngs) - margem, Math.min(...lats) - margem, Math.max(...lngs) + margem, Math.max(...lats) + margem];
}

const tileX = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

/** Quantos tiles a região tem entre os zooms informados. */
export function contarTiles([oeste, sul, leste, norte]: Limites, zoomMin: number, zoomMax: number): number {
  let total = 0;
  for (let z = zoomMin; z <= zoomMax; z++) {
    total += (Math.abs(tileX(leste, z) - tileX(oeste, z)) + 1) * (Math.abs(tileY(sul, z) - tileY(norte, z)) + 1);
  }
  return total;
}

/** Maior zoom que mantém o download dentro do limite de tiles (ou null se nem o mínimo cabe). */
export function zoomMaximoPermitido(limites: Limites, zoomMin = ZOOM_MIN_OFFLINE, zoomMax = ZOOM_MAX_OFFLINE): number | null {
  for (let z = zoomMax; z >= zoomMin; z--) {
    if (contarTiles(limites, zoomMin, z) <= LIMITE_TILES_OFFLINE) return z;
  }
  return null;
}

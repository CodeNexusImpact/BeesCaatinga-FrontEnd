import type { LocalizacaoMapa } from '@/types/mapa/mapaLocalizacao';

/** Na web o navegador já guarda o mapa em cache; o download de região é só do app (Android/iOS). */
export default function MapaOffline(_props: { pontos: LocalizacaoMapa[] }) {
  return null;
}

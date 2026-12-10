import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import cores from '@/constants/cores';
import Icon from '@/components/icon';

interface Props {
  children: React.ReactNode;
  titulo?: string;
  /** Texto de resumo, ex.: "12 registros encontrados" (use `contagem`). */
  resumo?: string;
}

/** "1 registro encontrado" / "3 registros encontrados". */
export const contagem = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Abre fragmentos (<>...</>) para tratar cada campo como um filtro. */
function achatar(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children)
    .filter(Boolean)
    .flatMap((f) => (React.isValidElement(f) && f.type === React.Fragment ? achatar((f.props as any).children) : [f]));
}

interface Chip {
  chave: string;
  texto: string;
  limpar: () => void;
}

/**
 * Lê os filtros ativos dos próprios campos: Selector (label/options/value/onSelect; vazio = "todos")
 * e FiltroInativos (valor/onChange/rotulo). Assim todas as telas ganham chips sem código extra.
 */
function chipsDe(itens: React.ReactNode[]): Chip[] {
  const chips: Chip[] = [];
  itens.forEach((filho, i) => {
    if (!React.isValidElement(filho)) return;
    const p: any = filho.props;
    if (Array.isArray(p.options) && typeof p.onSelect === 'function' && p.value) {
      const op = p.options.find((o: any) => o.value === p.value);
      if (!op) return;
      const rotulo = String(p.label ?? '').replace(/:\s*$/, '');
      chips.push({ chave: `s${i}`, texto: rotulo ? `${rotulo}: ${op.label}` : op.label, limpar: () => p.onSelect('') });
    } else if (typeof p.valor === 'boolean' && typeof p.onChange === 'function' && p.valor) {
      chips.push({ chave: `c${i}`, texto: p.rotulo ?? 'Mostrar inativos', limpar: () => p.onChange(false) });
    }
  });
  return chips;
}

/**
 * Barra de filtros padrão: os campos quebram linha sozinhos (compactos lado a lado), os filtros ativos
 * aparecem como chips com × e há "Limpar filtros". O resumo fica logo abaixo, sem colidir com as listas
 * (o Selector abre num Modal).
 */
export default function Filtros({ children, titulo = 'Filtros', resumo }: Props) {
  const itens = achatar(children);
  const chips = chipsDe(itens);
  return (
    <View style={styles.card} accessibilityRole="search" accessibilityLabel={titulo}>
      {!!titulo && <Text style={styles.titulo}>{titulo}</Text>}
      <View style={styles.grade}>
        {itens.map((filho, i) => {
          const compacto = React.isValidElement(filho) && (filho.props as any).compacto;
          return (
            <View key={i} style={[styles.item, compacto && styles.itemCompacto]}>
              {filho}
            </View>
          );
        })}
      </View>
      {chips.length > 0 && (
        <View style={styles.chips} testID="filtros-ativos">
          {chips.map((c) => (
            <Pressable key={c.chave} onPress={c.limpar} style={styles.chip} accessibilityRole="button" accessibilityLabel={`Remover filtro ${c.texto}`}>
              <Text style={styles.chipTexto} numberOfLines={1}>
                {c.texto}
              </Text>
              <Icon name="close" size={18} color={cores.texto} />
            </Pressable>
          ))}
          <Pressable onPress={() => chips.forEach((c) => c.limpar())} style={styles.limpar} accessibilityRole="button" accessibilityLabel="Limpar filtros">
            <Text style={styles.limparTexto}>Limpar filtros</Text>
          </Pressable>
        </View>
      )}
      {!!resumo && (
        <Text style={styles.resumo} accessibilityLiveRegion="polite">
          {resumo}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: cores.superficie, borderRadius: 16, borderWidth: 1, borderColor: cores.bordaSuave, padding: 14, gap: 10, width: '100%' },
  titulo: { fontSize: 17, fontWeight: 'bold', color: cores.texto },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  item: { flexGrow: 1, flexBasis: 220, minWidth: 0, maxWidth: '100%' },
  itemCompacto: { flexBasis: 120 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 12, paddingRight: 8, borderRadius: 999, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.destaque, maxWidth: '100%' },
  chipTexto: { fontSize: 15, color: cores.texto, flexShrink: 1 },
  limpar: { minHeight: 40, paddingHorizontal: 8, justifyContent: 'center' },
  limparTexto: { fontSize: 15, fontWeight: 'bold', color: cores.secundaria, textDecorationLine: 'underline' },
  resumo: { fontSize: 15, fontWeight: '600', color: cores.texto },
});

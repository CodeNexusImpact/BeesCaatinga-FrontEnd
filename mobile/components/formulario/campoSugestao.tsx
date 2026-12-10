import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, Role, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import cores from '@/constants/cores';
import Icon from '@/components/icon';
import { buscarSugestoes, CampoSugestao as CampoApi } from '@/services/sugestaoService';
import { lerHistorico, montarOpcoes, OpcaoSugestao, OrigemOpcao, removerDoHistorico } from '@/utils/sugestoes';

interface Props {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  dica?: string;
  /** Campo do GET /sugestoes (dados já cadastrados no servidor). */
  campoApi?: CampoApi;
  /** Chave do histórico local (valores salvos antes por este produtor neste aparelho). */
  campoLocal?: string;
  /** Opções fixas sugeridas (ex.: tipos comuns). */
  opcoes?: string[];
  multiline?: boolean;
  testID?: string;
  /** Mensagem de erro exibida abaixo do campo (substitui a dica). */
  erro?: string | null;
}

const NOME_ORIGEM: Record<OrigemOpcao, string> = {
  salva: 'Salva por você',
  cadastrada: 'Já cadastrada',
  comum: 'Sugestão',
};

const WEB = Platform.OS === 'web';
// 'listbox' é válido no react-native-web (ARIA), mas falta na união de tipos do RN.
const LISTBOX = 'listbox' as Role;

/**
 * Combobox ("select editável"): o campo continua livre para digitar, e o botão ▾ abre a lista
 * completa de opções (salvas pelo produtor, já cadastradas no servidor e listas fixas), mesmo com
 * o campo vazio. Tocar numa opção preenche o campo; o texto pode ser editado depois.
 * Opções salvas podem ser removidas (×). O valor novo entra no histórico quando a tela salva
 * (registrarHistorico, chamado pela tela após sucesso).
 *
 * Layout: a lista completa abre num Modal (não empurra a tela e funciona dentro de ScrollView no
 * celular). Na web, ao digitar, aparece também uma lista curta sobreposta (absoluta) com até 5 opções.
 */
export default function CampoSugestao({ rotulo, valor, onChange, placeholder, dica, campoApi, campoLocal, opcoes = [], multiline, testID, erro }: Props) {
  const [foco, setFoco] = useState(false);
  const [salvas, setSalvas] = useState<string[]>([]);
  const [cadastradas, setCadastradas] = useState<string[]>([]);
  const [aberto, setAberto] = useState(false);
  const [filtro, setFiltro] = useState('');
  const [aviso, setAviso] = useState('');
  const { height } = useWindowDimensions();

  const carregarSalvas = useCallback(() => {
    if (campoLocal) lerHistorico(campoLocal).then(setSalvas);
  }, [campoLocal]);

  useEffect(() => {
    let ativo = true;
    if (campoApi) buscarSugestoes(campoApi).then((l) => ativo && setCadastradas(l));
    if (campoLocal) lerHistorico(campoLocal).then((l) => ativo && setSalvas(l));
    return () => {
      ativo = false;
    };
  }, [campoApi, campoLocal]);

  const fontes = { salvas, cadastradas, comuns: opcoes };
  // Lista curta ao digitar (só web: sobreposição absoluta sem risco de toque fora dos limites no Android).
  const listaDigitando = WEB && foco && !aberto && valor.trim() ? montarOpcoes(fontes, valor, { limite: 5, ocultarIgual: true }) : [];
  const listaCompleta = aberto ? montarOpcoes(fontes, filtro) : [];
  const temOpcoes = montarOpcoes(fontes).length > 0;
  const textoNovo = filtro.trim();
  const filtroJaExiste = !!textoNovo && montarOpcoes(fontes, textoNovo).some((o) => o.valor.toLowerCase() === textoNovo.toLowerCase());

  const abrir = () => {
    carregarSalvas();
    setFiltro('');
    setAviso('');
    setAberto(true);
  };
  const fechar = () => setAberto(false);
  const escolher = (v: string) => {
    onChange(v);
    setAberto(false);
    setFoco(false);
  };
  const remover = async (v: string) => {
    if (!campoLocal) return;
    setSalvas(await removerDoHistorico(campoLocal, v));
    setAviso(`“${v}” foi removido das opções salvas.`);
  };

  return (
    <View style={[styles.container, { zIndex: listaDigitando.length ? 500 : 1 }]}>
      <Text style={styles.rotulo}>
        {rotulo}
      </Text>
      <View style={[styles.caixa, multiline && styles.caixaMulti, foco && styles.caixaFoco, !!erro && styles.caixaErro]}>
        <TextInput
          style={[styles.input, multiline && styles.multi]}
          value={valor}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={cores.placeholder}
          onFocus={() => setFoco(true)}
          onBlur={() => setTimeout(() => setFoco(false), 200)}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === 'Escape') setFoco(false);
          }}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          accessibilityLabel={rotulo}
          accessibilityHint={dica}
          role={WEB ? 'combobox' : undefined}
          aria-expanded={WEB ? listaDigitando.length > 0 : undefined}
          aria-autocomplete={WEB ? 'list' : undefined}
          testID={testID}
        />
        <Pressable
          onPress={abrir}
          style={({ pressed }) => [styles.botaoAbrir, multiline && styles.botaoAbrirMulti, pressed && styles.pressionado]}
          accessibilityRole="button"
          accessibilityLabel={`Ver opções de ${rotulo}`}
          accessibilityHint={temOpcoes ? 'Abre a lista de textos já usados' : 'Ainda não há textos salvos para este campo'}
          aria-haspopup={WEB ? 'listbox' : undefined}
          accessibilityState={{ expanded: aberto }}
          testID={testID ? `${testID}-opcoes` : undefined}
        >
          <Icon name="setaBaixo" size={26} color={cores.texto} />
        </Pressable>
      </View>

      {listaDigitando.length > 0 && (
        <View style={styles.listaFlutuante} role={LISTBOX} aria-label={`Sugestões de ${rotulo}`}>
          {listaDigitando.map((o) => (
            <Pressable
              key={o.valor}
              style={({ pressed, hovered }: any) => [styles.item, (pressed || hovered) && styles.itemAtivo]}
              onPress={() => escolher(o.valor)}
              role="option"
              aria-selected={false}
              accessibilityLabel={`${o.valor}, ${NOME_ORIGEM[o.origem]}`}
            >
              <Text style={styles.itemTexto} numberOfLines={2}>
                {o.valor}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!erro && (
        <Text style={styles.erro} accessibilityLiveRegion="polite">
          {erro}
        </Text>
      )}
      {!erro && !!dica && <Text style={styles.dica}>{dica}</Text>}

      <Modal visible={aberto} transparent animationType="fade" onRequestClose={fechar}>
        <View style={styles.sobreposicao}>
          <Pressable style={StyleSheet.absoluteFill} onPress={fechar} accessibilityLabel="Fechar lista" accessibilityRole="button" />
          <View style={[styles.painel, { maxHeight: Math.max(320, height * 0.8) }]} role="dialog" aria-label={`Opções de ${rotulo}`}>
            <View style={styles.cabecalho}>
              <Text style={styles.titulo} role="heading">
                {rotulo}
              </Text>
              <Pressable onPress={fechar} style={({ pressed }) => [styles.botaoFechar, pressed && styles.pressionado]} accessibilityRole="button" accessibilityLabel="Fechar">
                <Text style={styles.textoFechar}>Fechar</Text>
              </Pressable>
            </View>

            <Text style={styles.rotuloFiltro}>
              Procurar ou digitar um texto novo
            </Text>
            <TextInput
              style={styles.inputFiltro}
              value={filtro}
              onChangeText={setFiltro}
              placeholder="Digite para procurar"
              placeholderTextColor={cores.placeholder}
              accessibilityLabel={`Procurar opções de ${rotulo}`}
              role={WEB ? 'combobox' : undefined}
              aria-expanded={WEB ? true : undefined}
              aria-autocomplete={WEB ? 'list' : undefined}
              autoFocus={WEB}
              onSubmitEditing={() => textoNovo && escolher(textoNovo)}
              testID={testID ? `${testID}-filtro` : undefined}
            />

            {!!textoNovo && !filtroJaExiste && (
              <Pressable onPress={() => escolher(textoNovo)} style={({ pressed }) => [styles.botaoUsar, pressed && styles.pressionado]} accessibilityRole="button" accessibilityLabel={`Usar o texto ${textoNovo}`}>
                <Text style={styles.textoUsar} numberOfLines={2}>
                  Usar “{textoNovo}”
                </Text>
              </Pressable>
            )}

            {!!aviso && (
              <Text style={styles.aviso} accessibilityLiveRegion="polite" aria-live="polite">
                {aviso}
              </Text>
            )}

            <FlatList
              data={listaCompleta}
              keyExtractor={(o: OpcaoSugestao) => o.valor}
              keyboardShouldPersistTaps="handled"
              style={styles.lista}
              role={LISTBOX}
              aria-label={`Opções de ${rotulo}`}
              renderItem={({ item: o }) => {
                const atual = o.valor.toLowerCase() === valor.trim().toLowerCase();
                return (
                  <View style={[styles.linha, atual && styles.itemAtual]}>
                    <Pressable
                      style={({ pressed, hovered }: any) => [styles.itemModal, (pressed || hovered) && styles.itemAtivo]}
                      onPress={() => escolher(o.valor)}
                      role="option"
                      aria-selected={atual}
                      accessibilityLabel={`${o.valor}, ${NOME_ORIGEM[o.origem]}${atual ? ', escolhida' : ''}`}
                    >
                      <Text style={styles.itemTexto} numberOfLines={3}>
                        {o.valor}
                      </Text>
                      <Text style={styles.origem}>{NOME_ORIGEM[o.origem]}</Text>
                    </Pressable>
                    {o.origem === 'salva' && (
                      <Pressable
                        onPress={() => remover(o.valor)}
                        style={({ pressed }) => [styles.botaoRemover, pressed && styles.pressionado]}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover “${o.valor}” das opções salvas`}
                      >
                        <Icon name="close" size={20} color={cores.textoSecundario} />
                      </Pressable>
                    )}
                  </View>
                );
              }}
              ListEmptyComponent={
                <Text style={styles.vazio}>
                  {textoNovo
                    ? 'Nenhuma opção com esse texto.'
                    : 'Ainda não há textos salvos. Escreva no campo e salve o formulário: o texto fica guardado aqui para a próxima vez.'}
                </Text>
              }
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, width: '100%', position: 'relative' },
  rotulo: { fontSize: 16, fontWeight: 'bold', color: cores.texto },
  caixa: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: cores.borda, borderRadius: 8, minHeight: 48, backgroundColor: cores.superficie },
  caixaMulti: { alignItems: 'flex-start' },
  caixaFoco: { borderColor: cores.secundaria },
  caixaErro: { borderColor: cores.perigo },
  erro: { color: cores.perigo, fontSize: 15, fontWeight: '600' },
  input: { flex: 1, minHeight: 48, paddingHorizontal: 12, fontSize: 17, color: cores.texto },
  multi: { minHeight: 90, paddingTop: 10 },
  botaoAbrir: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: cores.bordaSuave },
  botaoAbrirMulti: { height: 48 },
  pressionado: { opacity: 0.6 },
  listaFlutuante: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: -2,
    backgroundColor: cores.superficie,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 8,
    overflow: 'hidden',
    zIndex: 9999,
    elevation: 6,
    boxShadow: '0px 4px 10px rgba(0,0,0,0.2)',
  },
  item: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: cores.bordaSuave },
  itemAtivo: { backgroundColor: cores.destaque },
  itemAtual: { backgroundColor: cores.superficieAlternativa },
  itemTexto: { fontSize: 17, color: cores.texto },
  dica: { fontSize: 14, color: cores.textoSecundario },

  sobreposicao: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  painel: { width: '100%', maxWidth: 520, backgroundColor: cores.superficie, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: cores.bordaSuave },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titulo: { flex: 1, fontSize: 19, fontWeight: 'bold', color: cores.texto },
  botaoFechar: { minHeight: 48, minWidth: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  textoFechar: { fontSize: 16, fontWeight: 'bold', color: cores.secundaria, textDecorationLine: 'underline' },
  rotuloFiltro: { fontSize: 15, color: cores.textoSecundario },
  inputFiltro: { borderWidth: 1, borderColor: cores.borda, borderRadius: 8, minHeight: 48, paddingHorizontal: 12, fontSize: 17, color: cores.texto, backgroundColor: cores.superficie },
  botaoUsar: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, backgroundColor: cores.primaria },
  textoUsar: { fontSize: 17, fontWeight: 'bold', color: cores.textoSobrePrimaria },
  aviso: { fontSize: 15, color: cores.textoSecundario },
  lista: { flexGrow: 0, borderWidth: 1, borderColor: cores.bordaSuave, borderRadius: 8 },
  linha: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: cores.bordaSuave },
  itemModal: { flex: 1, minHeight: 56, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  origem: { fontSize: 13, color: cores.textoSecundario },
  botaoRemover: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  vazio: { fontSize: 16, color: cores.textoSecundario, padding: 12 },
});

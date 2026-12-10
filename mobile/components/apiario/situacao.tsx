import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Checkbox from 'expo-checkbox';
import Botao from '@/components/formulario/botao';
import Subtexto from '@/components/subTexto';
import ModalConfirmacao from '@/components/notificacao/modalConfirmacao';
import cores from '@/constants/cores';
import { alerta } from '@/utils/alerta';
import { mensagemDeErro } from '@/utils/erros';

/** Selo "Inativo"/"Inativa" para listas, tabelas e seletores (D-001). */
export function SeloInativo({ feminino = false }: { feminino?: boolean }) {
  return (
    <View style={styles.selo} accessibilityLabel={feminino ? 'Inativa' : 'Inativo'}>
      <Text style={styles.seloTexto}>{feminino ? 'Inativa' : 'Inativo'}</Text>
    </View>
  );
}

/** Caixa "Mostrar inativos" (desmarcada por padrão: as listas mostram só os ativos). */
export function FiltroInativos({ valor, onChange, rotulo = 'Mostrar inativos', quantidade }: { valor: boolean; onChange: (v: boolean) => void; rotulo?: string; quantidade?: number }) {
  return (
    <Pressable
      onPress={() => onChange(!valor)}
      style={styles.filtro}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: valor }}
      accessibilityLabel={rotulo}
      testID="filtro-inativos"
    >
      <Checkbox value={valor} onValueChange={onChange} color={valor ? cores.secundaria : undefined} />
      <Text style={styles.filtroTexto}>
        {rotulo}
        {quantidade ? ` (${quantidade})` : ''}
      </Text>
    </Pressable>
  );
}

interface SecaoSituacaoProps {
  tipo: 'apiario' | 'colmeia';
  ativo: boolean;
  /** Chama o PATCH /inativar; deve lançar o erro da API (409 etc.). */
  inativar: () => Promise<unknown>;
  reativar: () => Promise<unknown>;
  /** Avisado depois que o servidor confirmou a nova situação. */
  onAlterado: (ativo: boolean) => void;
}

const TEXTOS = {
  apiario: {
    nome: 'apiário',
    ativo: 'Este apiário está ativo.',
    inativo: 'Este apiário está inativo: não aparece nas listas e não recebe novas colmeias. Nada foi apagado.',
    pergunta: 'Inativar este apiário?',
    explicacao:
      'Ele some das listas e não recebe novas colmeias, mas nada é apagado. Antes, inative as colmeias dele. Você pode reativar depois.',
    inativado: 'Apiário inativado.',
    reativado: 'Apiário reativado.',
  },
  colmeia: {
    nome: 'colmeia',
    ativo: 'Esta colmeia está ativa.',
    inativo: 'Esta colmeia está inativa: não aparece nas listas e não recebe novas vistorias nem produções. Nada foi apagado.',
    pergunta: 'Inativar esta colmeia?',
    explicacao: 'Ela some das listas, não recebe novas vistorias, mas nada é apagado. Você pode reativar depois.',
    inativado: 'Colmeia inativada.',
    reativado: 'Colmeia reativada.',
  },
};

/** Seção "Situação" das telas de edição: Inativar (com confirmação) ou Reativar. Nunca exclui (D-001). */
export function SecaoSituacao({ tipo, ativo, inativar, reativar, onAlterado }: SecaoSituacaoProps) {
  const t = TEXTOS[tipo];
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const executar = async (acao: 'inativar' | 'reativar') => {
    if (enviando) return;
    setConfirmar(false);
    setEnviando(true);
    try {
      await (acao === 'inativar' ? inativar() : reativar());
      onAlterado(acao === 'reativar');
      alerta('Pronto', acao === 'inativar' ? t.inativado : t.reativado);
    } catch (e) {
      alerta(acao === 'inativar' ? 'Não foi possível inativar' : 'Não foi possível reativar', mensagemDeErro(e, `Não foi possível alterar a situação do ${t.nome}.`));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <View style={styles.secao} testID="secao-situacao">
      <Subtexto>Situação</Subtexto>
      <View style={styles.linha}>
        {!ativo && <SeloInativo feminino={tipo === 'colmeia'} />}
        <Text style={styles.texto}>{ativo ? t.ativo : t.inativo}</Text>
      </View>
      {ativo ? (
        <Botao title={enviando ? 'Inativando...' : 'Inativar'} iconName="close" cor="branca" onPress={() => !enviando && setConfirmar(true)} />
      ) : (
        <Botao title={enviando ? 'Reativando...' : 'Reativar'} cor="secundaria" onPress={() => executar('reativar')} />
      )}
      <ModalConfirmacao
        visivel={confirmar}
        titulo={t.pergunta}
        mensagem={t.explicacao}
        textoConfirmar="Inativar"
        textoCancelar="Cancelar"
        aoConfirmar={() => executar('inativar')}
        aoCancelar={() => setConfirmar(false)}
        aoFechar={() => setConfirmar(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  selo: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: cores.textoSecundario,
    backgroundColor: cores.superficieAlternativa,
  },
  seloTexto: { fontSize: 13, fontWeight: 'bold', color: cores.textoSecundario },
  filtro: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 4 },
  filtroTexto: { fontSize: 16, color: cores.texto },
  secao: { gap: 8, width: '100%' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  texto: { fontSize: 16, color: cores.texto, flexShrink: 1 },
});

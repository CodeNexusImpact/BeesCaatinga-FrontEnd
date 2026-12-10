import Botao from '@/components/formulario/botao';
import CampoSugestao from '@/components/formulario/campoSugestao';
import { registrarHistorico } from '@/utils/sugestoes';
import Input from '@/components/formulario/input';
import Selector from '@/components/formulario/selector';
import ModalSucesso from '@/components/notificacao/modalSucesso';
import cores from '@/constants/cores';
import layout from '@/constants/layout';
import { maskDate } from '@/utils/masks';
import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { cadastrarInsumo } from '@/services/insumoService';
import { useAuth } from '@/hooks/useAuth';
import Checkbox from 'expo-checkbox';
import { alerta, alertaSalvo } from '@/utils/alerta';
import { mensagemDeErro } from '@/utils/erros';

export default function CadastrarInsumo() {
  const router = useRouter();
  const { user } = useAuth();

  // --- Estados do Formulário (Espelho do db.json) ---
  const [dataInsumo, setDataInsumo] = useState(new Date().toLocaleDateString('pt-BR'));
  const [nome, setNome] = useState('');
  const [tipoInsumo, setTipoInsumo] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [unidadeMedida, setUnidadeMedida] = useState('');
  const [dataValidade, setDataValidade] = useState('18/05/2027');
  const [semValidade, setSemValidade] = useState(false);
  const [observacoes, setObservacoes] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalSucessoVisivel, setModalSucessoVisivel] = useState(false);
  // Depois da 1ª tentativa de salvar, os erros acompanham o preenchimento.
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const erros = {
    nome: tentouSalvar && !nome.trim() ? 'Campo obrigatório.' : undefined,
    quantidade: tentouSalvar && !quantidade ? 'Informe a quantidade.' : undefined,
    tipo: tentouSalvar && !tipoInsumo ? 'Escolha o tipo.' : undefined,
  };

  const handleSubmit = async () => {
    if (isSubmitting || !user?.id) return;
    
    if (!nome.trim() || !quantidade || !tipoInsumo) {
      setTentouSalvar(true);
      alerta('Faltam dados', 'Preencha os campos marcados em vermelho.');
      return;
    }

    // PAYLOAD
    // Espelha InsumoCriadoDTO do backend (datas dd/MM/yyyy; sem validade = null).
    const payload = {
      dataEntrada: dataInsumo,
      nome,
      tipo: tipoInsumo,
      quantidade: parseFloat(quantidade.replace(',', '.')),
      unidadeMedida: unidadeMedida || undefined,
      dataValidade: semValidade || !dataValidade ? undefined : dataValidade,
      observacoes,
    };

    try {
      setIsSubmitting(true);
      const salvo = await cadastrarInsumo(user.id, payload);
      registrarHistorico('insumo.nome', nome);
      registrarHistorico('insumo.observacoes', observacoes);
      if (salvo?.pendente) alertaSalvo(salvo, '');
      else setModalSucessoVisivel(true);
    } catch (error) {
      console.error('❌ [CADASTRAR INSUMO] Erro:', error);
      alerta('Erro', mensagemDeErro(error, 'Não foi possível realizar o cadastro.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDataInsumoChange = (text: string) => {
    setDataInsumo(maskDate(text));
  };

  const handleDataValidadeChange = (text: string) => {
    setDataValidade(maskDate(text));
  };

  // --- Opções ---
  const tipoInsumoOptions = [
    { label: 'Alimentação', value: 'Alimentação' },
    { label: 'Medicamento', value: 'Medicamento' },
    { label: 'Equipamento', value: 'Equipamento' },
    { label: 'Outro', value: 'Outro' },
  ];

  const unidadeMedidaOptions = [
    { label: 'Kg', value: 'KILOGRAMA' },
    { label: 'g', value: 'GRAMA' },
    { label: 'L', value: 'LITRO' },
    { label: 'mL', value: 'MILILITRO' },
    { label: 'Unidade(s)', value: 'UNIDADE' },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      <Stack.Screen options={{ title: 'Cadastrar Insumo' }} />
      
      <Input
        label="Data de Entrada:"
        value={dataInsumo}
        onChangeText={handleDataInsumoChange}
        placeholder="dd/mm/aaaa"
        iconName="calendar"
        maxLength={10}
      />

      <View style={{ zIndex: 40 }}>
        <CampoSugestao rotulo="Nome do insumo*" valor={nome} onChange={setNome} placeholder="Ex: Cera Alveolada" campoApi="nomeInsumo" campoLocal="insumo.nome" erro={erros.nome} />
      </View>

      <View style={[styles.row, { zIndex: 30 }]}>
        <View style={styles.inputMetade}>
          <Input
            label="Quantidade*"
            erro={erros.quantidade}
            value={quantidade}
            onChangeText={(text) => setQuantidade(text.replace(/[^0-9.,]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="0,0"
          />
        </View>
        <View style={styles.inputMetade}>
          <Selector
            label="Unidade medida"
            options={unidadeMedidaOptions}
            value={unidadeMedida}
            onSelect={setUnidadeMedida}
            placeholder="Selecione"
          />
        </View>
      </View>

      <View style={{ zIndex: 20 }}>
        <Selector
          label="Tipo de insumo*"
          erro={erros.tipo}
          options={tipoInsumoOptions}
          value={tipoInsumo}
          onSelect={setTipoInsumo}
          placeholder="Selecione o tipo"
        />
      </View>

      <Input
        label="Data de validade:"
        value={semValidade ? 'Não se aplica' : dataValidade}
        onChangeText={handleDataValidadeChange}
        placeholder="dd/mm/aaaa"
        iconName="calendar"
        editable={!semValidade}
        style={semValidade ? styles.inputDisabled : {}}
        maxLength={10}
      />

      <View style={styles.checkboxContainer}>
        <Checkbox
          value={semValidade}
          onValueChange={setSemValidade}
          color={semValidade ? cores.primaria : undefined}
        />
        <Text style={styles.checkboxLabel}>Não se aplica / Sem validade</Text>
      </View>

      <CampoSugestao
        rotulo="Observações (opcional)"
        valor={observacoes}
        onChange={setObservacoes}
        placeholder="Notas adicionais..."
        campoLocal="insumo.observacoes"
        dica="Ex.: fornecedor, lote do fabricante, onde está guardado."
        multiline
      />

      <Botao
        title={isSubmitting ? "Enviando..." : "Salvar Registro"}
        onPress={handleSubmit}
        cor="primaria"
        style={styles.button}
      />

      <ModalSucesso
        visivel={modalSucessoVisivel}
        mensagem="Insumo cadastrado com sucesso!"
        aoFechar={() => {
          setModalSucessoVisivel(false);
          router.push('/insumos/listar');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: cores.fundo,
  },
  contentContainer: {
    padding: layout.espacamento.amigavel,
    gap: layout.espacamento.colega,
    paddingBottom: 50,
  },
  row: {
    flexDirection: 'row', flexWrap: 'wrap', // empilha em telas estreitas (celular)
    justifyContent: 'space-between',
    gap: layout.espacamento.amigavel,
  },
  inputMetade: { flexGrow: 1, flexBasis: 240 },
  button: {
    marginTop: layout.espacamento.social,
  },
  textArea: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  inputDisabled: {
    backgroundColor: cores.superficieAlternativa,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: -8,
  },
  checkboxLabel: {
    fontSize: 14,
    color: cores.texto,
  },
});

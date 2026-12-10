import cores from '@/constants/cores';
import layout from '@/constants/layout';
import React, { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Icon from '@/components/icon';
import { Typography } from '@/styles/fonts.styles';

interface Option {
    label: string;
    value: string;
}

interface SelectorProps {
    label?: string;
    options: Option[];
    onSelect: (value: string) => void;
    placeholder?: string;
    iconName?: string;
    style?: any;
    value?: string; 
    /** Mensagem de erro exibida abaixo do campo. */
    erro?: string | null;
    /** Em barras de filtro: ocupa meia largura (ex.: Ano e Mês lado a lado). Lido por components/filtros. */
    compacto?: boolean;
}

const Selector: React.FC<SelectorProps> = ({
    label,
    options,
    onSelect,
    placeholder = "Selecione uma opção",
    iconName,
    style,
    value, 
    erro,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const { height: altura } = useWindowDimensions();

    // Controlado quando `value` é passado; caso contrário mantém o rótulo internamente.
    const [labelInterno, setLabelInterno] = useState<string | null>(null);
    const selectedLabel = value !== undefined
        ? (options.find(opt => opt.value === value)?.label ?? null)
        : labelInterno;

   
    const handleSelect = (selectedValue: string) => {
        const selectedOption = options.find(opt => opt.value === selectedValue);

        if (selectedOption) {
            setLabelInterno(selectedOption.label);
            onSelect(selectedOption.value);       
        }
        setIsOpen(false);
    };

    const textoRotulo = label ? label.replace(/:\s*$/, "") : undefined;
    return (
        <View style={styles.campo}>
            {textoRotulo && <Text style={[styles.label, Typography.Negrito]}>{textoRotulo}</Text>}
            <View style={[styles.container, style, !!erro && styles.containerErro]}>
                {iconName && (
                    <View style={{ marginRight: layout.espacamento.texto }}>
                        <Icon name={iconName} color={cores.secundaria}/>
                    </View>
                )}
                <View style={styles.inputWrapper}>
                    <TouchableOpacity
                        style={styles.touchable}
                        onPress={() => setIsOpen(!isOpen)}
                        accessibilityRole="button"
                        accessibilityLabel={`${textoRotulo ?? placeholder}: ${selectedLabel ?? 'nada selecionado'}`}
                        accessibilityState={{ expanded: isOpen }}
                        aria-expanded={isOpen}
                        testID="selector-gatilho"
                    >
                        <Text style={[styles.inputText, Typography.Texto, { color: selectedLabel ? cores.texto : cores.placeholder }]}>
                            {selectedLabel ? selectedLabel : placeholder}
                        </Text>
                        <Icon name={isOpen ? "setaCima" : "setaBaixo"} size={22} />
                    </TouchableOpacity>
                </View>
            </View>
            {!!erro && <Text style={styles.erro} accessibilityLiveRegion="polite">{erro}</Text>}

            {/* A lista abre num Modal (web e celular): fica sempre por cima, opaca, e não é cortada por cards/ScrollView. */}
            <Modal visible={isOpen} transparent animationType="fade" onRequestClose={() => setIsOpen(false)}>
                <View style={styles.sobreposicao}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setIsOpen(false)} accessibilityRole="button" accessibilityLabel="Fechar lista" />
                    <View style={[styles.painel, { maxHeight: Math.max(300, altura * 0.75) }]} accessibilityViewIsModal>
                        <View style={styles.cabecalho}>
                            <Text style={styles.titulo}>{textoRotulo ?? placeholder}</Text>
                            <Pressable onPress={() => setIsOpen(false)} style={styles.botaoFechar} accessibilityRole="button" accessibilityLabel="Fechar">
                                <Text style={styles.textoFechar}>Fechar</Text>
                            </Pressable>
                        </View>
                        <FlatList
                            data={options}
                            keyExtractor={(item) => item.value}
                            style={styles.lista}
                            renderItem={({ item }) => {
                                const ativa = item.label === selectedLabel;
                                return (
                                    <TouchableOpacity
                                        style={[styles.option, ativa && styles.optionAtiva]}
                                        onPress={() => handleSelect(item.value)}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: ativa }}
                                        aria-selected={ativa}
                                        testID="selector-opcao"
                                        accessibilityLabel={item.label}
                                    >
                                        <Text style={[styles.optionText, ativa && styles.optionTextAtiva]}>{item.label}</Text>
                                        {ativa && <Icon name="success" size={22} color={cores.texto} />}
                                    </TouchableOpacity>
                                );
                            }}
                            ListEmptyComponent={<Text style={[styles.optionText, { padding: 12, color: cores.textoSecundario }]}>Nenhuma opção disponível</Text>}
                        />
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    campo: {
        width: '100%',
        gap: 4,
        position: 'relative',
    },
    container: {
        width: '100%',
        minHeight: layout.toqueMinimo,
        paddingHorizontal: layout.espacamento.amigavel,
        alignItems: 'center',
        flexDirection: 'row',
        borderWidth: 1,
        borderRadius: layout.borderRadius.r25,
        paddingVertical: layout.espacamento.texto,
        backgroundColor: cores.branco,
        borderColor: cores.borda,
        position: 'relative',
    },
    containerErro: {
        borderColor: cores.perigo,
        borderWidth: 2,
    },
    erro: {
        color: cores.perigo,
        fontSize: 15,
        fontWeight: '600',
    },
    label: {
        fontSize: 16,
        color: cores.texto,
    },
    inputWrapper: {
        flex: 1,
        justifyContent: 'center',
    },
    touchable: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        minHeight: 44,
        paddingHorizontal: 10,
    },
    inputText: {
        fontSize: 17,
        flex: 1,
    },
    sobreposicao: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
    painel: { width: '100%', maxWidth: 480, backgroundColor: cores.superficie, borderRadius: 16, padding: 12, gap: 8, borderWidth: 1, borderColor: cores.borda },
    cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 },
    titulo: { flex: 1, fontSize: 18, fontWeight: 'bold', color: cores.texto },
    botaoFechar: { minHeight: 48, minWidth: 48, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center' },
    textoFechar: { fontSize: 16, fontWeight: 'bold', color: cores.secundaria, textDecorationLine: 'underline' },
    lista: { flexGrow: 0, borderWidth: 1, borderColor: cores.bordaSuave, borderRadius: 8, backgroundColor: cores.superficie },
    optionTextAtiva: { fontWeight: 'bold' },
    optionAtiva: {
        backgroundColor: cores.destaque,
    },
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 48,
        justifyContent: 'center',
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: cores.bordaSuave,
    },
    optionText: {
        fontSize: 17,
        color: cores.texto,
    },
});

export default Selector;
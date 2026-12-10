import React, { useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import ColmeiaItem from '@/components/apiario/colmeiaItem';
import Icon from '@/components/icon';
import cores from '@/constants/cores';
import LinhaDivisoria from '@/components/linhaDivisoria';

import { ApiarioRetornoDTO } from '@/types/apiario';
import { apiarioAtivo, colmeiaAtiva } from '@/services/situacao';
import { SeloInativo } from '@/components/apiario/situacao';


const ApiarioList: React.FC<{ apiario: ApiarioRetornoDTO; mostrarInativos?: boolean }> = ({ apiario, mostrarInativos = false }) => {
    const { id, nome, colmeias = [] } = apiario;
    const ativo = apiarioAtivo(apiario);
    // Colmeias inativas só aparecem com "Mostrar inativos" (D-001).
    const colmeiasVisiveis = mostrarInativos ? colmeias : colmeias.filter(colmeiaAtiva);
    const [isExpanded, setIsExpanded] = useState(false);
    const router = useRouter();

    const colmeiasTotal = colmeias.length;
    const colmeiasAtivas = colmeias.filter(colmeiaAtiva).length;

    function openApiarioDetails() {
        router.push({ pathname: '/apiario/editar', params: { id: String(id) } });
    }


    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.header} onPress={openApiarioDetails}>
                    <Text style={styles.number}>{id}</Text>
                    <Text style={styles.text}>{nome}</Text>
                    {!ativo && <View style={{ marginLeft: 8 }}><SeloInativo /></View>}
                </TouchableOpacity>
                {/* <Icon name={icon} size={24} color={cores.texto} /> */}
                <TouchableOpacity style={styles.header} onPress={() => setIsExpanded(!isExpanded)}>
                    <View style={styles.numberContainer} >
                        <Text style={styles.values}>{colmeiasAtivas}/{colmeiasTotal}</Text>
                    </View>

                    <Icon name={isExpanded ? 'chevronUp' : 'chevronDown'} size={24} color={cores.texto} />
                </TouchableOpacity>
            </View>
            {isExpanded && (
                <View>
                    <LinhaDivisoria />
                    <FlatList
                        data={colmeiasVisiveis}
                        keyExtractor={(item, index) => item?.id ? String(item.id) : String(index)}
                        style={{ backgroundColor: cores.cores.base[10] }}
                        renderItem={({ item }) => (
                            <ColmeiaItem id={item.id} identificador={item.identificador} statusColmeia={item.statusColmeia} apiarioId={id} />
                        )}
                    />
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginVertical: 10,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
        borderRadius: 8,
        overflow: 'hidden',
        color: cores.textoSecundario,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        backgroundColor: cores.cores.base[0],
        justifyContent: 'space-between',
    },
    number: {
        fontSize: 18,
        fontWeight: 'bold',
        marginRight: 10,
    },
    text: {
        fontSize: 16,
    },
    numberContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: 'auto',
        backgroundColor: cores.cores.base[10],
        borderRadius: 18,
    },
    values: {
        fontSize: 16,
        marginHorizontal: 5,
    },
});

export default ApiarioList;
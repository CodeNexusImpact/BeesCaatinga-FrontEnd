import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ApiarioRetornoDTO } from '@/types/apiario';
import { listarApiariosPorProdutor } from '@/services/apiarioService';
import { useAuth } from '@/hooks/useAuth';

/** Apiários do produtor; recarrega ao voltar para a tela (ex.: depois de inativar/reativar). */
export function useApiarios() {
    const [apiarios, setApiarios] = useState<ApiarioRetornoDTO[]>([]);
    const [loading, setLoading] = useState(true);
    const { user, session } = useAuth();

    useFocusEffect(
        useCallback(() => {
            let ativo = true;
            const idDoProdutor = Number(user?.id);
            if (!session || !user?.id || isNaN(idDoProdutor)) return;
            listarApiariosPorProdutor(idDoProdutor)
                .then((data) => ativo && setApiarios(data))
                .catch((error) => console.error('Erro ao buscar apiários:', error))
                .finally(() => ativo && setLoading(false));
            return () => {
                ativo = false;
            };
        }, [session, user?.id]),
    );

    return { apiarios, loading };
}

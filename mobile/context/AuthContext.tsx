import React, { createContext, useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import api, { definirAoExpirarSessao } from '@/services/api';
import { definirUsuarioOffline, limparCacheDoUsuario } from '@/services/offline';
import * as SecureStore from 'expo-secure-store';

// Utilitário para persistência multiplataforma
const storage = {
    getItem: async (key: string) => {
        if (Platform.OS === 'web') {
            return localStorage.getItem(key);
        }
        return await SecureStore.getItemAsync(key);
    },
    setItem: async (key: string, value: string) => {
        if (Platform.OS === 'web') {
            localStorage.setItem(key, value);
        } else {
            await SecureStore.setItemAsync(key, value);
        }
    },
    removeItem: async (key: string) => {
        if (Platform.OS === 'web') {
            localStorage.removeItem(key);
        } else {
            await SecureStore.deleteItemAsync(key);
        }
    }
};

// Definição do tipo do Produtor conforme o retorno do Backend
interface Produtor {
    id: number;
    email: string;
    nomeCompleto: string;
    nomeDaEmpresa?: string;
    telefone?: string;
    genero?: string;
    endereco?: string;
    caminhoDaFoto?: string;
}

interface AuthContextType {
    session: string | null;
    user: Produtor | null;
    isLoading: boolean;
    /** true quando o app saiu sozinho porque o servidor recusou o token (401). */
    sessaoExpirada: boolean;
    signIn: (email: string, senha: string) => Promise<void>;
    signOut: () => Promise<void>;
    atualizarUsuario: (produtor: Produtor) => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
    session: null,
    user: null,
    isLoading: true,
    sessaoExpirada: false,
    signIn: async () => { },
    signOut: async () => { },
    atualizarUsuario: async () => { },
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [session, setSession] = useState<string | null>(null);
    const [user, setUser] = useState<Produtor | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [sessaoExpirada, setSessaoExpirada] = useState(false);

    // 401 em qualquer tela: o interceptor já limpou o storage; aqui o app sai de fato
    // (o RootLayout leva ao login). A fila offline do usuário fica guardada para o próximo login.
    const expirarSessao = useCallback(() => {
        setSession((atual) => {
            if (atual) setSessaoExpirada(true);
            return null;
        });
        setUser(null);
        definirUsuarioOffline(null).catch(() => {});
    }, []);

    useEffect(() => {
        definirAoExpirarSessao(expirarSessao);
        return () => definirAoExpirarSessao(null);
    }, [expirarSessao]);

    useEffect(() => {
        const loadStorageData = async () => {
            try {
                const storedUser = await storage.getItem('user_data');
                const storedToken = await storage.getItem('user_token');

                if (storedUser && storedToken) {
                    const produtor: Produtor = JSON.parse(storedUser);
                    await definirUsuarioOffline(produtor?.id ?? null);
                    setUser(produtor);
                    setSession(storedToken);
                }
            } catch (e) {
                console.error('Erro ao carregar dados do storage', e);
            } finally {
                setIsLoading(false);
            }
        };

        loadStorageData();
    }, []);


    const signIn = async (email: string, senha: string) => {
        let resposta: Produtor & { token?: string };
        try {
            const response = await api.post<Produtor & { token?: string }>('/login', { email: email.trim().toLowerCase(), senha });
            resposta = response.data;
        } catch (error: any) {
            // Backend responde 401 com ErrorResponse { status, error, message, timestamp }.
            const status = error?.response?.status;
            const mensagem: string | undefined = error?.response?.data?.message;
            if (status === 401) throw new Error(mensagem || 'E-mail ou senha inválidos');
            if (error?.code === 'ECONNABORTED') throw new Error('O servidor demorou para responder (ele pode estar iniciando). Aguarde alguns segundos e tente novamente.');
            if (!error?.response) throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão.');
            throw new Error(mensagem || 'Erro ao efetuar login. Tente novamente.');
        }

        const { token, ...produtor } = resposta;
        if (!token) {
            throw new Error('Resposta de login inválida: token ausente.');
        }

        await storage.setItem('user_token', token);
        await storage.setItem('user_data', JSON.stringify(produtor));
        await definirUsuarioOffline(produtor.id ?? null);

        // O Contexto apenas atualiza o estado; o redirecionamento é responsabilidade do RootLayout.
        setSessaoExpirada(false);
        setSession(token);
        setUser(produtor);
    };

    const signOut = async () => {
        try {
            await storage.removeItem('user_token');
            await storage.removeItem('user_data');
            // Cache de leitura é apagado; a fila de envios pendentes do usuário é preservada
            // (separada por id) e volta quando ele entrar de novo. Outro usuário não a vê.
            await limparCacheDoUsuario(user?.id ?? null);
            await definirUsuarioOffline(null);

            // Limpa o estado. O RootLayout detectará a mudança e levará ao login.
            setSessaoExpirada(false);
            setSession(null);
            setUser(null);
        } catch (e) {
            console.error('Erro ao efetuar logout:', e);
        }
    };

    // Atualiza os dados do produtor em memória e no storage (ex.: após editar o perfil).
    const atualizarUsuario = async (produtor: Produtor) => {
        await storage.setItem('user_data', JSON.stringify(produtor));
        setUser(produtor);
    };

    return (
        <AuthContext.Provider value={{ session, user, isLoading, sessaoExpirada, signIn, signOut, atualizarUsuario }}>
            {children}
        </AuthContext.Provider>
    );
}
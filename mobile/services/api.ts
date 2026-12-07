import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'user_token';
const USER_KEY = 'user_data';

// URL da API definida em tempo de build via EXPO_PUBLIC_API_URL (ver .env.example).
const resolveBaseUrl = (): string => {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (__DEV__) return 'http://localhost:8080';
  console.warn('[api] EXPO_PUBLIC_API_URL não definida; usando a mesma origem.');
  return '';
};

export const BASE_URL = resolveBaseUrl();

const api = axios.create({
  baseURL: BASE_URL,
  // 60s: o backend de homologação (Render gratuito) pode levar ~1 min para "acordar".
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const getToken = async (): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') return localStorage.getItem(TOKEN_KEY);
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
};

const clearStorage = async () => {
  try {
    if (Platform.OS === 'web') {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(USER_KEY);
    }
  } catch (e) {
    console.error('Erro ao limpar storage no interceptor:', e);
  }
};

// Anexa o token de sessão (Bearer) em todas as requisições, se existir.
api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Quem reage à sessão expirada (o AuthContext registra: sai do app e volta ao login com aviso).
let aoExpirarSessao: (() => void) | null = null;
export const definirAoExpirarSessao = (fn: (() => void) | null) => {
  aoExpirarSessao = fn;
};

// Sessão inválida/expirada: só em 401 de requisição que levava token (404 é recurso inexistente,
// e o 401 do /login é senha errada, não sessão expirada).
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const cabecalho: string | undefined = error?.config?.headers?.Authorization;
    if (error.response?.status === 401 && cabecalho) {
      // 401 atrasado de uma requisição feita com um token antigo (ex.: antes de um novo login)
      // não pode derrubar a sessão nova: só expira se o token usado ainda é o atual.
      const tokenUsado = String(cabecalho).replace(/^Bearer\s+/i, '');
      const tokenAtual = await getToken();
      if (tokenAtual && tokenAtual === tokenUsado) {
        await clearStorage();
        aoExpirarSessao?.();
      }
    }
    return Promise.reject(error);
  }
);

export default api;

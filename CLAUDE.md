# BeesCaatinga — Frontend

App de gestão apícola (Expo 57 / React Native 0.86 / expo-router / TypeScript). Código em `mobile/`. Usuário final: apicultor com baixo letramento digital — textos simples em pt-BR, botões grandes, ícone sempre com rótulo.

## Comandos
- Qualidade: `cd mobile && npm run lint && npm run typecheck && npm run build:web`
- E2E: `npm run e2e` / `npm run e2e:visual` (ver skill `qa-app`)
- Deploy hml: skill `deploy-hml`

## Convenções
- API via `EXPO_PUBLIC_API_URL` (`services/api.ts`, timeout 60 s, JWT no interceptor, logout só em 401).
- Telas de lista usam `components/telaLista.tsx`; cores/tamanhos só via tokens de `tema/` (tema claro/escuro e fonte grande).
- Mensagens: `utils/alerta.ts` (funciona na web). Sem dados mockados.
- Offline: fila com `Idempotency-Key`; não quebre a sincronização.
- Mel: kg ↔ litro com densidade padrão 1,42 kg/L (ajustável em Configurações).
- Branch de trabalho: `claude/homologacao-producao`. Commits em português, Conventional Commits.

## Skills
`qa-app`, `deploy-hml` (projeto); `webapp-testing`, `frontend-design` (anthropics/skills, Apache-2.0).
Backend: repositório `BeesCaatinga-BackEnd`.

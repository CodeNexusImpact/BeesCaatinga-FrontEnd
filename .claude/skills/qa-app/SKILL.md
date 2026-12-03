---
name: qa-app
description: Verificação de qualidade do app BeesCaatinga (lint, tipos, build web, testes E2E e matriz visual com Playwright). Use antes de commit/deploy ou ao pedir "testar", "QA", "conferir telas".
---
# QA do app (pasta `mobile/`)

Ordem barata → cara; pare no primeiro erro e corrija.
```bash
cd mobile && npm run lint && npm run typecheck && npm run build:web
```
E2E (Playwright já instalado; não rode `playwright install`):
```bash
cd mobile && BASE_URL=https://beescaatinga-hml.vercel.app npm run e2e
```
```bash
cd mobile && BASE_URL=https://beescaatinga-hml.vercel.app npm run e2e:visual
```
- `e2e/run.js`: fluxo completo (cadastro → login → apiário → colmeia → vistoria → produção → lote → relatório → offline/sincronizar).
- `e2e/matriz-visual.js`: todas as rotas × 4 tamanhos (detecta sobreposição e rolagem horizontal).
- Contas de teste usam e-mail `@teste.com`.

Regras de QA: na web `Alert.alert` não aparece, use `utils/alerta.ts`; seletores com `exact: true` ou `getByRole`; confira o dado salvo na API, não só a mensagem de sucesso.

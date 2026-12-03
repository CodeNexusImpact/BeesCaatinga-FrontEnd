---
name: deploy-hml
description: Publica o app BeesCaatinga em homologação (web na Vercel e APK Android no EAS). Use ao pedir "subir", "publicar", "redeploy" ou "gerar APK".
---
# Deploy de homologação (frontend)

Branch de homologação: `claude/homologacao-producao`. Sempre rode `qa-app` (lint, typecheck, build) antes.

## Web (Vercel, projeto `beescaatinga-hml`)
Push no branch dispara o deploy. Para forçar (o proxy da sessão injeta o token):
```bash
curl -sS -X POST "https://api.vercel.com/v13/deployments?teamId=team_YstpyLAVGMxHSdiKIJ7Zzehm" \
  -H "Authorization: Bearer x" -H "Content-Type: application/json" \
  -d '{"name":"beescaatinga-hml","project":"beescaatinga-hml","target":"production","gitSource":{"type":"github","repoId":1331334805,"ref":"claude/homologacao-producao"}}' | jq '{id,url,readyState}'
```
Link: https://beescaatinga-hml.vercel.app (CSP e rewrites SPA em `mobile/vercel.json`).

## APK Android (EAS, perfil `preview`)
```bash
cd mobile && EXPO_TOKEN=proxy npx eas-cli build -p android --profile preview --non-interactive --no-wait
```
O perfil aponta para `https://beescaatinga-api-hml.onrender.com`. Em CI: `.github/workflows/android-apk.yml` (precisa do secret `EXPO_TOKEN`).

## Depois do deploy
Rode `npm run e2e` com `BASE_URL=https://beescaatinga-hml.vercel.app` e confira a API em `/actuator/health` (a 1ª chamada pode levar até 60 s: plano gratuito do Render hiberna).

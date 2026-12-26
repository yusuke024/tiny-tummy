# AGENTS.md — TinyTummy Agent Guide

This repository is an open-source, self-hostable baby food and hydration tracker designed to be cloned and deployed cleanly by humans or AI coding agents using environment parameters alone.

## 1. Architecture Summary

- **Frontend (`src/`):** React 19 + Vite 6 + Tailwind CSS v4 SPA/PWA. All baby logs, profiles, goals, shortcuts, and chat transcripts are stored client-side in `localStorage` with JSON export/import (including iOS Share Sheet / iCloud Drive support).
- **Backend (`server.ts`, `server/`):** Express server serving the Vite SPA (`dist/`) and protecting AI endpoints:
  - `server/config.ts` — Explicit env var parser (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `SESSION_SECRET`, `AUTH_MODE`, `AUTH_STORE_PATH`).
  - `server/ai/` — Provider-agnostic AI engine supporting `gemini`, `openai`, `anthropic`, and `openai-compatible` (Ollama, OpenRouter, Groq, vLLM).
  - `server/auth/` — Pure `node:crypto` HMAC-SHA256 one-time invite tokens (`/#invite=<token>`) and sliding `HttpOnly` session cookies (`tinytummy_session`), with optional atomic JSON persistence (`AUTH_STORE_PATH`).
  - `scripts/invite.ts` — Offline CLI (`npm run invite`) that mints single-use pairing URLs without connecting to the server (works even when Cloud Run is scaled to zero).

## 2. Commands

```bash
npm install                                      # Install dependencies
npm run dev                                      # Local dev server with Vite middleware
npm run lint                                     # TypeScript typecheck (tsc --noEmit)
npm test                                         # Run unit & integration tests (node:test via tsx)
npm run build                                    # Build frontend (dist/) + server bundle (dist/server.cjs)
npm start                                        # Run production server (set NODE_ENV=production)
npm run invite -- --url https://app.example.com  # Generate 1-time pairing link + QR code
npm run invite -- --url https://app.example.com --json  # Machine-readable JSON output for agents
```

## 3. Required & Optional Parameters for Deployment

Before deploying on behalf of a user, collect or generate these parameters:

| Parameter | Required | Notes |
|---|---|---|
| `AI_PROVIDER` | Yes | One of `gemini`, `openai`, `anthropic`, `openai-compatible` |
| `AI_API_KEY` | Yes* | Provider API key (*optional only for unauthenticated local Ollama) |
| `AI_MODEL` | Optional* | Vision-capable model ID (*required when `AI_PROVIDER=openai-compatible`) |
| `AI_FALLBACK_MODELS` | Optional | Comma-separated backup models |
| `AI_BASE_URL` | For `openai-compatible` | Base URL ending in `/v1` (e.g. `https://openrouter.ai/api/v1`) |
| `SESSION_SECRET` | Yes (unless `AUTH_MODE=none`) | Generate with `openssl rand -hex 32`. Never hardcode or commit. |
| `AUTH_MODE` | Optional | `invite` (default in production) or `none` (private LAN/Tailscale only) |
| `AUTH_STORE_PATH` | Optional | Set to `/data/auth.json` on Docker/VPS with a mounted volume; omit on stateless serverless |
| `PORT` | Optional | Defaults to `3000`; automatically overridden by Cloud Run / PaaS `PORT` |
| `APP_URL` | Optional | Deployed public origin (e.g. `https://tiny-tummy-xxx.run.app`) |

## 4. Standard Agent Deployment Playbooks

### A. Docker Compose (Home Server / VPS / Local)
1. Copy `.env.example` to `.env` and populate `AI_PROVIDER`, `AI_API_KEY`, and a generated `SESSION_SECRET`.
2. Run `docker compose up -d --build`.
3. Verify `curl -fsS http://localhost:3000/api/health` returns `{"status":"ok","authMode":"invite","aiConfigured":true,...}`.
4. Mint the user's first one-time invite link:
   ```bash
   SESSION_SECRET="<secret>" npm run invite -- --url http://localhost:3000 --json
   ```
   (On first boot with an empty `/data/auth.json`, the container also prints a one-time setup link to stdout logs.)

### B. Google Cloud Run (Stateless)
1. Generate `SESSION_SECRET=$(openssl rand -hex 32)`.
2. Deploy with `--max-instances=1` (ensures in-memory single-use invite replay protection stays consistent on one container):
   ```bash
   gcloud run deploy tiny-tummy \
     --source . \
     --region <REGION> \
     --allow-unauthenticated \
     --max-instances=1 \
     --set-env-vars "NODE_ENV=production,AI_PROVIDER=<PROVIDER>,AI_MODEL=<MODEL_OR_EMPTY>" \
     --set-secrets "AI_API_KEY=<AI_SECRET>:latest,SESSION_SECRET=<SESSION_SECRET>:latest"
   ```
   *(Or pass secrets via env vars / Secret Manager per project policy—never print secrets in chat logs.)*
3. Verify `GET <DEPLOYED_URL>/api/health`.
4. Mint and hand off the user's first one-time pairing link:
   ```bash
   SESSION_SECRET="<secret>" npm run invite -- --url <DEPLOYED_URL> --json
   ```

### C. Bare Node.js (Node 22+)
```bash
npm ci && npm run build
NODE_ENV=production AI_PROVIDER=<PROVIDER> AI_API_KEY=<KEY> SESSION_SECRET=<SECRET> npm start
```

## 5. Guardrails & Invariants

- **Never expose AI API keys to the browser.** All LLM requests must stay server-side behind `requireAuth` in `server/app.ts`.
- **Never commit `.env`, `SESSION_SECRET`, or API keys.**
- **Preserve client `localStorage` keys** (`baby_name`, `baby_birthday`, `baby_sex`, `nutrition_goals`, `baby_nutrition_logs`, `tinytummy_speed_log_shortcuts_v2`, `baby_nutrition_chats`) and the v1 backup JSON schema so existing users never lose data on upgrade.
- **Keep invite tokens in URL `#fragment` (`/#invite=...`)** and claim strictly via `POST /api/auth/claim` so messaging-app link preview crawlers never burn single-use invites.
- **Adding a new AI provider:** Implement `AIProvider` in `server/ai/providers/<name>.ts`, register it in `server/config.ts` and `server/ai/index.ts`, and add mocked tests in `server/__tests__/ai.test.ts`.

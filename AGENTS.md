# AGENTS.md — TinyTummy Agent Guide

TinyTummy is a zero-backend, static Progressive Web App (PWA) for baby food and hydration tracking with browser-direct Bring Your Own Key (BYOK) AI analysis.

## 1. Architecture Summary

- **100% Static Frontend (`src/`, `public/`):** React 19 + Vite 6 + Tailwind CSS v4 SPA/PWA. Built with `base: "./"` so `dist/` deploys cleanly to GitHub Pages subpaths or any static host with zero backend, zero server auth, and zero environment variables.
- **Client-Side Storage (`localStorage`):**
  - User data keys (preserve across upgrades): `baby_name`, `baby_birthday`, `baby_sex`, `nutrition_goals`, `baby_nutrition_logs`, `tinytummy_speed_log_shortcuts_v2`, `baby_nutrition_chats`.
  - BYOK AI config key (kept strictly separate from backup exports): `tinytummy_ai_config_v1`.
- **BYOK AI Adapter (`src/lib/llm.ts`):** Zero-dependency browser `fetch` adapter supporting Google Gemini, OpenAI, Anthropic Claude (`anthropic-dangerous-direct-browser-access: true`), and Custom OpenAI-compatible endpoints (OpenRouter, Groq, Ollama), including live model fetching (`fetchProviderModels`) and client-side Canvas JPEG downscaling (`prepareImageForVision`).
- **UI Components:**
  - `src/App.tsx` — Dashboard, date navigator, onboarding welcome modal (including 1-tap JSON backup import), Settings modal, and iCloud/JSON export & merge restore.
  - `src/components/AiSettingsPanel.tsx` — Guided BYOK provider/key/model/thinking-level settings UI.
  - `src/components/LogEntryForm.tsx` — AI photo/ingredient analysis + offline Manual Quick Add.
  - `src/components/TrendChart.tsx` — 7-day calorie & hydration SVG trend chart.
- **Deployment (`.github/workflows/pages.yml`):** Zero-secret GitHub Pages workflow building and publishing `./dist` on push to `main`.

## 2. Commands

```bash
npm install     # Install frontend/dev dependencies
npm run dev     # Start local Vite dev server
npm run lint    # TypeScript typecheck (tsc --noEmit)
npm test        # Run BYOK adapter unit tests (tsx --test src/lib/__tests__/*.test.ts)
npm run build   # Build static PWA into dist/
npm run preview # Preview static dist/ locally
```

## 3. Guardrails & Invariants

- **Stay 100% static / zero-backend:** Do not introduce server runtimes, required backend env vars, or login walls.
- **Never include `tinytummy_ai_config_v1` (API keys) in `generateBackupPayload()`** so exported/shared JSON backups never leak credentials.
- **Preserve all client `localStorage` data keys** and the v1 JSON backup schema so existing users can always restore/merge backups seamlessly.
- **Keep relative asset paths (`./`)** across `vite.config.ts`, `index.html`, `public/manifest.json`, `public/sw.js`, and `src/main.tsx` so GitHub Pages subpath hosting works without breaking PWA caching.
- **Adding a new AI provider:** Extend `PROVIDERS`, `buildFoodAnalysisRequest`, `buildFoodChatRequest`, `extractResponseContent`, and `fetchProviderModels` in `src/lib/llm.ts`, and add mocked tests in `src/lib/__tests__/llm.test.ts`.

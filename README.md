# TinyTummy — Static Offline Baby Food & Hydration Tracker (BYOK AI)

**TinyTummy** is an open-source, zero-backend Progressive Web App (PWA) for tracking your baby's daily calories, water/fluid intake, and developmental feeding notes—100% static, offline-ready, with **no accounts, no passcodes, and no server required**.

Optionally plug in **your own API key (BYOK)** in Settings to unlock AI meal photo nutrition analysis and pediatric follow-up chat using **Google Gemini**, **OpenAI (GPT)**, **Anthropic (Claude)**, or any **OpenAI-compatible / local Ollama** endpoint directly from your browser.

---

## Features

- **100% Static & Zero Backend:** Host for free on GitHub Pages, Cloudflare Pages, Netlify, or Vercel—no server, database, or environment variables required.
- **Offline-First & Private:** All baby logs, profiles, daily goals, speed-log shortcuts, and chat notes live strictly in your browser (`localStorage`), with one-tap **iCloud Drive / JSON Backup & Restore** (including **Import from Existing Backup File** right on the first-open welcome screen).
- **Bring Your Own Key (BYOK) AI:**
  - Supports **Google Gemini** (with optional thinking level, defaulting to `gemini-4-helium` / `high` when available), **OpenAI (GPT)**, **Anthropic (Claude)** (direct browser CORS supported), and **Custom / Local** endpoints (OpenRouter, Groq, Ollama, LM Studio).
  - Automatically fetches live models from your chosen provider and downscales/compresses phone meal photos right in the browser before uploading.
  - API keys are stored strictly in browser `localStorage` (`tinytummy_ai_config_v1`), sent directly to your chosen provider, and **never** included in exported backup JSON files.
- **Works Great Without AI Too:** Manual Quick Add, customizable Speed Log hydration buttons, 7-day trend charts, and iCloud JSON backups all work completely offline with zero API key.

---

## Quick Start (Local Development)

```bash
git clone https://github.com/yusuke024/tiny-tummy.git
cd tiny-tummy
npm install
npm run dev
```

Build the static PWA (`dist/`):

```bash
npm run build
npm run preview
```

---

## Deploying to GitHub Pages (Zero Secrets)

This repository includes [`.github/workflows/pages.yml`](./.github/workflows/pages.yml), which builds `dist/` and deploys to GitHub Pages using GitHub's built-in `GITHUB_TOKEN` (zero repository secrets required):

1. Fork or clone this repository (make sure it is **Public** for free GitHub Pages).
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push to `main` (or trigger **Deploy Static PWA to GitHub Pages** manually in the Actions tab).

Your static PWA will be live at `https://<your-username>.github.io/tiny-tummy/`.

---

## Supported BYOK AI Providers

Open **Settings & Backup → AI Model Setup (BYOK)** inside the app:

| Provider | API Key Source | Notes |
|---|---|---|
| **Google Gemini** | [Google AI Studio](https://aistudio.google.com/apikey) | Live model discovery, supports `gemini-4-helium` / `gemini-2.5-flash` + thinking level selector. Tip: restrict your key in GCP to Generative Language API + your site's HTTP referrer. |
| **OpenAI (GPT)** | [OpenAI Platform](https://platform.openai.com/api-keys) | Vision analysis with strict JSON schema (`gpt-4o-mini`, `gpt-4o`, `gpt-4.1-mini`). |
| **Anthropic (Claude)** | [Anthropic Console](https://console.anthropic.com/settings/keys) | Direct browser access enabled automatically (`claude-sonnet-4-5`, `claude-haiku-4-5`). |
| **Custom / Local** | [OpenRouter](https://openrouter.ai/keys), Groq, Ollama, LM Studio | Any OpenAI-compatible `/v1` Base URL + optional keyless local server mode (for Ollama, set `OLLAMA_ORIGINS="*"`). |

---

## Migrating Data or Sharing via iCloud Drive

- **Exporting from an existing device:** Open **Settings & Backup → Backup to iCloud** (uses iOS Share Sheet → **Save to Files** into iCloud Drive, or downloads a `.json` file).
- **Importing on a new device or new URL:** On first open, tap **Import from Existing Backup File (.json)** right inside the welcome screen (or use **Settings & Backup → Restore Backup** anytime to merge or replace logs).

---

## Development & Testing

```bash
npm run lint   # TypeScript typecheck (tsc --noEmit)
npm test       # Run BYOK adapter unit tests (tsx --test)
npm run build  # Build static PWA into dist/
```

---

## Medical Disclaimer

TinyTummy's AI calorie, moisture, allergen, and feeding estimates are **informational approximations only** and are **not medical or pediatric advice**. Always consult your pediatrician regarding your infant's nutrition, hydration targets, allergies, and feeding milestones.

---

## License

[MIT](./LICENSE)

# TinyTummy — Open-Source Baby Food & Hydration Tracker

**TinyTummy** is a self-hostable, privacy-first PWA for tracking your baby's daily calories, water/fluid intake, and developmental feeding notes—powered by **your choice of AI model** (Google Gemini, OpenAI GPT, Anthropic Claude, OpenRouter, or local Ollama) and protected with **one-time invite links** (no accounts, no sign-up, no database required).

---

## Features

- **Pluggable AI Nutrition Analysis:** Upload a meal photo, pick structured ingredients, or type a description to estimate calories (`kcal`), moisture/fluid (`ml`), allergens, choking precautions, and age-appropriate feeding guidance.
- **Pediatric Follow-Up Chat:** Ask follow-up questions on any logged meal with full context of your baby's age and meal notes.
- **Any AI Provider:** Works out of the box with **Google Gemini**, **OpenAI (GPT)**, **Anthropic (Claude)**, and any **OpenAI-compatible API** (OpenRouter, Groq, vLLM, or local **Ollama**).
- **One-Time Invite Auth (No Signup/Login):** Pair family devices via single-use, 15-minute expiring links or locally generated QR codes. Paired devices receive a sliding 1-year `HttpOnly` session cookie that protects your server's AI API key.
- **Private & Offline-Friendly:** All logs, baby profiles, and goals live directly on your device (`localStorage`) with one-tap **iCloud Drive / JSON export & merge restore** for backing up or sharing between parents.

---

## Quick Start

### Option 1: Docker Compose (Recommended for Home Server / VPS / Local)

```bash
git clone https://github.com/yusuke024/tiny-tummy.git
cd tiny-tummy
cp .env.example .env
```

Edit `.env` and set at minimum:

```env
AI_PROVIDER="gemini"                # gemini | openai | anthropic | openai-compatible
AI_API_KEY="your-provider-api-key"
SESSION_SECRET="<output of: openssl rand -hex 32>"
APP_URL="http://localhost:3000"
```

Start the app:

```bash
docker compose up -d --build
```

Check container logs for your first-time setup link, or mint one anytime:

```bash
npm run invite -- --url http://localhost:3000
```

### Option 2: Node.js (Node 22+)

```bash
npm install
cp .env.example .env
# Edit .env with AI_PROVIDER, AI_API_KEY, and SESSION_SECRET
npm run build
NODE_ENV=production npm start
```

### Option 3: Google Cloud Run (Stateless)

```bash
SESSION_SECRET=$(openssl rand -hex 32)

gcloud run deploy tiny-tummy \
  --source . \
  --region us-east1 \
  --allow-unauthenticated \
  --max-instances=1 \
  --set-env-vars "NODE_ENV=production,AI_PROVIDER=gemini,AI_API_KEY=YOUR_KEY,SESSION_SECRET=${SESSION_SECRET}"
```

Then mint your initial one-time pairing link from your laptop (works even when Cloud Run is scaled to zero):

```bash
SESSION_SECRET="${SESSION_SECRET}" npm run invite -- --url https://your-service.run.app
```

> **Tip:** See [AGENTS.md](./AGENTS.md) if you want an AI coding agent to clone, configure, and deploy TinyTummy for you automatically.

---

## Supported AI Providers

| `AI_PROVIDER` | Required Env Vars | Optional `AI_MODEL` Default |
|---|---|---|
| `gemini` | `AI_API_KEY` | `gemini-4-helium` (`high` thinking) → `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.1-flash-lite` → `gemini-2.5-flash` |
| `openai` | `AI_API_KEY` | `gpt-4o-mini` → `gpt-4o` |
| `anthropic` | `AI_API_KEY` | `claude-sonnet-4-20250514` → `claude-3-5-haiku-latest` |
| `openai-compatible` | `AI_BASE_URL`, `AI_MODEL` (`AI_API_KEY` optional for local Ollama) | *(set `AI_MODEL` explicitly)* |

> **Note on Photos:** Meal photo analysis requires a vision-capable model (e.g., Gemini Flash/Pro, GPT-4o / 4o-mini, Claude Sonnet/Haiku, Llama Vision, Qwen-VL). Text/ingredient logging and follow-up chat work with any text model.

---

## How One-Time Invite Authentication Works

1. **First device:** Run `npm run invite -- --url <your-url>` (or copy the first-boot link from Docker logs). Open it on your phone and tap **Connect This Device**.
2. **Inviting family:** Inside the app, open **Settings & Backup → Family Access & AI Engine** and tap **Generate 1-Time Invite Link**. Share the link or let your partner scan the QR code (generated 100% locally in your browser).
3. **Why it's safe:**
   - Invite links carry a cryptographically signed HMAC-SHA256 token in the URL `#fragment` (never sent in HTTP GET logs or consumed by WhatsApp/LINE/iMessage link preview bots).
   - Once claimed via `POST /api/auth/claim`, the token is immediately invalidated and replaced with a sliding 1-year `HttpOnly`, `SameSite=Lax`, `Secure` session cookie.
   - All `/api/analyze-food`, `/api/food-chat`, and `/api/auth/invite` endpoints reject unauthenticated requests with `401`.
4. **Recovery if all devices are lost:** Run `npm run invite -- --url <your-url>` using your `SESSION_SECRET` to generate a fresh 1-time pairing link—no database or redeploy required.
5. **Private network / Tailscale:** Set `AUTH_MODE=none` to disable app-level pairing when running strictly behind a private VPN or edge proxy.

---

## iPhone iCloud Backup & Family Sharing

TinyTummy keeps your family's data private on your device (`localStorage`):
- **Back up to iCloud Drive:** Tap **Settings & Backup → Backup to iCloud** → choose **Save to Files** → save into **iCloud Drive**.
- **Share logs with your partner:** Save backups into a **Shared iCloud Drive folder** (or AirDrop the JSON file). Your partner can tap **Restore Backup → Merge with Existing Logs** to combine entries without duplicates.

---

## Development & Testing

```bash
npm run dev    # Start Express + Vite HMR server
npm run lint   # TypeScript typecheck
npm test       # Run backend auth & AI adapter test suite
npm run build  # Build production frontend & server bundle
```

---

## Medical Disclaimer

TinyTummy's AI calorie, moisture, allergen, and feeding estimates are **informational approximations only** and are **not medical or pediatric advice**. Always consult your pediatrician regarding your infant's nutrition, hydration targets, allergies, and feeding milestones.

---

## License

[MIT](./LICENSE)

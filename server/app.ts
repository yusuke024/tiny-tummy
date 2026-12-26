import express, { type Express, type Request, type Response } from "express";
import { createAIProvider, getAIProviderSummary } from "./ai/index.ts";
import { formatAIErrorMessage } from "./ai/retry.ts";
import type { AIProvider } from "./ai/types.ts";
import {
  clearSessionCookie,
  createRateLimiter,
  createRequireAuthMiddleware,
  evaluateAuthRequest,
  isHttpsRequest,
  securityHeadersMiddleware,
  setSessionCookie,
} from "./auth/middleware.ts";
import { AuthStore } from "./auth/store.ts";
import {
  mintInviteToken,
  mintSessionToken,
  verifyInviteToken,
  verifyLegacyPasscode,
  type SessionTokenPayload,
} from "./auth/tokens.ts";
import { loadConfig, type AppConfig } from "./config.ts";

export interface CreateAppOptions {
  config?: AppConfig;
  store?: AuthStore;
  aiProvider?: AIProvider | null;
  claimRateLimitMax?: number;
}

function extractRawToken(input: string): string {
  const trimmed = input.trim();
  const hashIdx = trimmed.indexOf("#invite=");
  if (hashIdx !== -1) {
    return trimmed.slice(hashIdx + "#invite=".length).split("&")[0].trim();
  }
  const bareIdx = trimmed.indexOf("invite=");
  if (bareIdx !== -1 && (trimmed.includes("://") || trimmed.startsWith("invite="))) {
    return trimmed.slice(bareIdx + "invite=".length).split("&")[0].trim();
  }
  return trimmed;
}

function inferDeviceLabel(userAgent: string): string {
  const ua = userAgent || "";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android Device";
  if (/Macintosh|Mac OS X/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows PC";
  if (/Linux/i.test(ua)) return "Linux Device";
  return "Paired Device";
}

function resolvePublicBaseUrl(req: Request, configuredAppUrl: string | null): string {
  if (configuredAppUrl) {
    return configuredAppUrl;
  }
  const proto = isHttpsRequest(req) ? "https" : "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export function createApp(options: CreateAppOptions = {}): {
  app: Express;
  config: AppConfig;
  store: AuthStore;
} {
  const config = options.config ?? loadConfig();
  const store = options.store ?? new AuthStore(config.auth.storePath);
  const aiSummary = getAIProviderSummary(config.ai);

  let cachedProvider: AIProvider | null = options.aiProvider ?? null;
  const getProvider = (): AIProvider => {
    if (!cachedProvider) {
      cachedProvider = createAIProvider(config.ai);
    }
    return cachedProvider;
  };

  const app = express();
  app.set("trust proxy", 1);
  app.use(securityHeadersMiddleware);

  // Set up larger limits for base64 multi-part image uploads
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ limit: "15mb", extended: true }));

  const requireAuth = createRequireAuthMiddleware(config.auth, store);
  const claimRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: options.claimRateLimitMax ?? 10,
  });

  // Public health endpoint for container orchestrators, Cloud Run, and deploy agents
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      version: config.version,
      authMode: config.auth.mode,
      aiConfigured: aiSummary.configured,
      aiProvider: aiSummary.provider,
    });
  });

  // Public auth status check (also performs sliding session cookie renewal)
  app.get("/api/auth/status", (req: Request, res: Response) => {
    const authResult = evaluateAuthRequest(req, res, config.auth, store);
    res.json({
      authenticated: authResult.authenticated,
      appVersion: config.version,
      authMode: config.auth.mode,
      persistentDevices: store.isPersistent(),
      currentDeviceId: authResult.session?.sid || null,
      aiProvider: aiSummary.provider,
      aiProviderLabel: aiSummary.providerLabel,
      aiModel: aiSummary.model,
      aiThinkingLevel: aiSummary.thinkingLevel,
      aiConfigured: aiSummary.configured,
    });
  });

  // Claim a single-use HMAC invite token and issue an HttpOnly session cookie
  app.post("/api/auth/claim", claimRateLimiter, (req: Request, res: Response) => {
    if (config.auth.mode === "none") {
      return res.json({ success: true, authMode: "none" });
    }

    if (config.auth.mode !== "invite" || !config.auth.sessionSecret) {
      return res.status(503).json({
        error:
          "Server authentication is not configured. Set SESSION_SECRET on the server.",
      });
    }

    const rawInput = typeof req.body?.token === "string" ? req.body.token : "";
    const token = extractRawToken(rawInput);

    if (!token) {
      return res.status(400).json({ error: "Invite token is required." });
    }

    const verified = verifyInviteToken(token, config.auth.sessionSecret);
    if (!verified.ok) {
      const reason = "reason" in verified ? verified.reason : "invalid";
      if (reason === "expired") {
        return res.status(410).json({
          error:
            "This invite link has expired. Please generate a new one-time invite link.",
        });
      }
      return res.status(401).json({
        error: "Invalid invite link. Please check the link or request a new one.",
      });
    }

    const consumed = store.consumeInvite(
      verified.payload.jti,
      verified.payload.exp
    );
    if (!consumed) {
      return res.status(410).json({
        error:
          "This one-time invite link has already been used. Please generate a new one.",
      });
    }

    const session = mintSessionToken({
      secret: config.auth.sessionSecret,
      ttlDays: config.auth.sessionTtlDays,
      epoch: config.auth.sessionEpoch,
      revocationEpoch: store.getRevocationEpoch(),
    });

    const userAgent = String(req.headers["user-agent"] || "").slice(0, 160);
    const providedLabel =
      typeof req.body?.deviceLabel === "string"
        ? req.body.deviceLabel.trim().slice(0, 64)
        : "";
    const label =
      providedLabel ||
      verified.payload.label ||
      inferDeviceLabel(userAgent);
    const nowIso = new Date().toISOString();

    if (store.isPersistent()) {
      store.registerDevice({
        sid: session.payload.sid,
        label,
        userAgent,
        createdAt: nowIso,
        lastSeenAt: nowIso,
      });
    }

    setSessionCookie(req, res, session.token, config.auth.sessionTtlDays);
    return res.json({
      success: true,
      deviceId: session.payload.sid,
      deviceLabel: label,
    });
  });

  // Silent one-way migration for v1 devices holding a matching stored passcode.
  // Active only while LEGACY_PASSCODE (or APP_PASSCODE) is explicitly set on the server.
  app.post(
    "/api/auth/migrate-passcode",
    claimRateLimiter,
    (req: Request, res: Response) => {
      if (
        config.auth.mode !== "invite" ||
        !config.auth.sessionSecret ||
        !config.auth.legacyPasscode
      ) {
        return res.status(404).json({
          error: "Passcode migration is not enabled on this server.",
        });
      }

      const provided =
        typeof req.body?.passcode === "string" ? req.body.passcode : "";
      if (!provided.trim()) {
        return res.status(400).json({ error: "Passcode is required." });
      }

      if (!verifyLegacyPasscode(provided, config.auth.legacyPasscode)) {
        return res.status(401).json({ error: "Invalid passcode." });
      }

      const session = mintSessionToken({
        secret: config.auth.sessionSecret,
        ttlDays: config.auth.sessionTtlDays,
        epoch: config.auth.sessionEpoch,
        revocationEpoch: store.getRevocationEpoch(),
      });

      const userAgent = String(req.headers["user-agent"] || "").slice(0, 160);
      const label = `${inferDeviceLabel(userAgent)} (Migrated)`;
      const nowIso = new Date().toISOString();

      if (store.isPersistent()) {
        store.registerDevice({
          sid: session.payload.sid,
          label,
          userAgent,
          createdAt: nowIso,
          lastSeenAt: nowIso,
        });
      }

      setSessionCookie(req, res, session.token, config.auth.sessionTtlDays);
      return res.json({
        success: true,
        migrated: true,
        deviceId: session.payload.sid,
        deviceLabel: label,
      });
    }
  );

  // Sign out current device
  app.post("/api/auth/logout", (req: Request, res: Response) => {
    const authResult = evaluateAuthRequest(req, res, config.auth, store);
    if (authResult.session?.sid && store.isPersistent()) {
      store.revokeDevice(authResult.session.sid);
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  // Generate a fresh single-use family invite link (requires an already-paired device)
  app.post("/api/auth/invite", requireAuth, (req: Request, res: Response) => {
    if (config.auth.mode !== "invite" || !config.auth.sessionSecret) {
      return res.status(400).json({
        error: "Invite links are only used when AUTH_MODE=invite is active.",
      });
    }

    const requestedTtl = Number.parseInt(String(req.body?.ttlMinutes ?? ""), 10);
    const ttlMinutes = Number.isFinite(requestedTtl)
      ? Math.min(60, Math.max(1, requestedTtl))
      : config.auth.inviteTtlMinutes;
    const label =
      typeof req.body?.label === "string"
        ? req.body.label.trim().slice(0, 64)
        : undefined;

    const { token, expiresAt } = mintInviteToken({
      secret: config.auth.sessionSecret,
      ttlMinutes,
      label,
    });

    const baseUrl = resolvePublicBaseUrl(req, config.appUrl);
    const inviteUrl = `${baseUrl}/#invite=${token}`;

    return res.json({
      token,
      inviteUrl,
      expiresAt,
      ttlMinutes,
    });
  });

  // List paired devices (populated when AUTH_STORE_PATH is configured)
  app.get("/api/auth/devices", requireAuth, (req: Request, res: Response) => {
    const session = (req as any).authSession as SessionTokenPayload | null;
    res.json({
      persistent: store.isPersistent(),
      currentDeviceId: session?.sid || null,
      devices: store.isPersistent() ? store.listDevices() : [],
    });
  });

  // Revoke an individual paired device (persistent store mode)
  app.delete(
    "/api/auth/devices/:sid",
    requireAuth,
    (req: Request, res: Response) => {
      if (!store.isPersistent()) {
        return res.status(400).json({
          error:
            "Per-device revocation requires AUTH_STORE_PATH. Use Revoke All Devices or rotate SESSION_SECRET instead.",
        });
      }

      const sid = String(req.params.sid || "").trim();
      const removed = store.revokeDevice(sid);
      if (!removed) {
        return res.status(404).json({ error: "Device not found." });
      }

      const session = (req as any).authSession as SessionTokenPayload | null;
      if (session?.sid === sid) {
        clearSessionCookie(req, res);
      }

      return res.json({ success: true });
    }
  );

  // Revoke all paired devices
  app.post(
    "/api/auth/revoke-all",
    requireAuth,
    (req: Request, res: Response) => {
      const revocationEpoch = store.revokeAllDevices();
      clearSessionCookie(req, res);
      return res.json({
        success: true,
        persistent: store.isPersistent(),
        revocationEpoch,
      });
    }
  );

  // Protected API endpoint for analyzing baby food photos or descriptions
  app.post(
    "/api/analyze-food",
    requireAuth,
    async (req: Request, res: Response) => {
      try {
        const { image, mimeType, description } = req.body || {};

        if (!image && !description) {
          return res.status(400).json({
            error:
              "Please provide either an image or a text description of the baby food.",
          });
        }

        const provider = getProvider();
        const data = await provider.analyzeFood({
          imageBase64: image || undefined,
          mimeType: mimeType || undefined,
          description: description || undefined,
        });

        return res.json(data);
      } catch (error: unknown) {
        console.error("Failed to analyze baby food:", error);
        const errorMessage = formatAIErrorMessage(
          error,
          "An error occurred while analyzing the baby food."
        );
        return res.status(500).json({ error: errorMessage });
      }
    }
  );

  // Protected API endpoint for follow-up conversational pediatric advice
  const handleFoodChat = async (req: Request, res: Response) => {
    try {
      const {
        foodName,
        originalNotes,
        question,
        history,
        babyName,
        babyAge,
        babySex,
      } = req.body || {};

      if (!foodName) {
        return res.status(400).json({ error: "Missing food item name." });
      }
      if (!question) {
        return res.status(400).json({ error: "Missing question to AI." });
      }

      const provider = getProvider();
      const text = await provider.foodChat({
        foodName,
        originalNotes,
        question,
        history: Array.isArray(history) ? history : undefined,
        babyName,
        babyAge,
        babySex,
      });

      return res.json({ text });
    } catch (error: unknown) {
      console.error("Failed to fetch food advice from AI:", error);
      const errorMessage = formatAIErrorMessage(
        error,
        "Error processing conversational advice response."
      );
      return res.status(500).json({ error: errorMessage });
    }
  };

  app.post("/api/food-chat", requireAuth, handleFoodChat);
  // Preserved route alias for existing clients / bookmarks
  app.post("/api/gemini/food-chat", requireAuth, handleFoodChat);

  return { app, config, store };
}

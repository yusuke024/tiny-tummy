import type { NextFunction, Request, Response } from "express";
import type { AuthConfig } from "../config.ts";
import type { AuthStore } from "./store.ts";
import {
  mintSessionToken,
  verifySessionToken,
  type SessionTokenPayload,
} from "./tokens.ts";

export const SESSION_COOKIE_NAME = "tinytummy_session";
const SLIDING_RENEWAL_INTERVAL_SEC = 24 * 60 * 60; // Refresh cookie at most once per 24h

export interface AuthenticatedContext {
  authenticated: boolean;
  session: SessionTokenPayload | null;
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string") {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  return false;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  ttlDays: number
): void {
  const maxAge = Math.max(86400, Math.round(ttlDays * 86400));
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.path.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store");
  }
  next();
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
}) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const key = req.ip || req.socket.remoteAddress || "unknown";

    // Periodically prune stale IP keys to prevent unbounded memory growth
    if (buckets.size > 1000) {
      for (const [k, timestamps] of buckets.entries()) {
        const fresh = timestamps.filter((t) => t > cutoff);
        if (fresh.length === 0) {
          buckets.delete(k);
        } else {
          buckets.set(k, fresh);
        }
      }
    }

    const recent = (buckets.get(key) || []).filter((t) => t > cutoff);
    if (recent.length >= options.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldest + options.windowMs - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: "Too many attempts. Please wait a few minutes and try again.",
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}

export function evaluateAuthRequest(
  req: Request,
  res: Response,
  authConfig: AuthConfig,
  store: AuthStore,
  nowMs: number = Date.now()
): AuthenticatedContext {
  if (authConfig.mode === "none") {
    return { authenticated: true, session: null };
  }

  if (authConfig.mode !== "invite" || !authConfig.sessionSecret) {
    return { authenticated: false, session: null };
  }

  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return { authenticated: false, session: null };
  }

  const verified = verifySessionToken(rawToken, {
    secret: authConfig.sessionSecret,
    expectedEpoch: authConfig.sessionEpoch,
    minRevocationEpoch: store.getRevocationEpoch(),
    nowMs,
  });

  if (!verified.ok) {
    clearSessionCookie(req, res);
    return { authenticated: false, session: null };
  }

  if (!store.isDeviceAllowed(verified.payload.sid)) {
    clearSessionCookie(req, res);
    return { authenticated: false, session: null };
  }

  store.touchDevice(verified.payload.sid, nowMs);

  // Sliding session renewal: refresh cookie if issued > 24h ago
  const nowSec = Math.floor(nowMs / 1000);
  if (nowSec - verified.payload.iat >= SLIDING_RENEWAL_INTERVAL_SEC) {
    const renewed = mintSessionToken({
      secret: authConfig.sessionSecret,
      ttlDays: authConfig.sessionTtlDays,
      epoch: authConfig.sessionEpoch,
      revocationEpoch: store.getRevocationEpoch(),
      sid: verified.payload.sid,
      nowMs,
    });
    setSessionCookie(req, res, renewed.token, authConfig.sessionTtlDays);
  }

  return { authenticated: true, session: verified.payload };
}

export function createRequireAuthMiddleware(
  authConfig: AuthConfig,
  store: AuthStore
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (authConfig.mode === "unconfigured") {
      res.status(503).json({
        error:
          "Server authentication is not configured. Set SESSION_SECRET (or AUTH_MODE=none for private networks).",
      });
      return;
    }

    const result = evaluateAuthRequest(req, res, authConfig, store);
    if (!result.authenticated) {
      res.status(401).json({
        error:
          "This device is not paired. Please open a one-time invite link to continue.",
      });
      return;
    }

    (req as any).authSession = result.session;
    next();
  };
}

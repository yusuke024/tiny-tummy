import crypto from "node:crypto";

export interface InviteTokenPayload {
  t: "invite";
  jti: string;
  iat: number;
  exp: number;
  label?: string;
}

export interface SessionTokenPayload {
  t: "session";
  sid: string;
  iat: number;
  exp: number;
  epoch: string;
  rev: number;
}

export type TokenVerifyResult<T> =
  | { ok: true; payload: T }
  | { ok: false; reason: "invalid" | "expired" | "revoked" };

function deriveSubkey(secret: string, purpose: string): Buffer {
  return crypto.createHmac("sha256", secret).update(purpose).digest();
}

function signPayload(payload: object, key: Buffer): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", key)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(
  token: string,
  key: Buffer
): { ok: true; payload: T } | { ok: false } {
  if (!token || typeof token !== "string") {
    return { ok: false };
  }
  const parts = token.trim().split(".");
  if (parts.length !== 2) {
    return { ok: false };
  }

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return { ok: false };
  }

  const expectedSigBuf = crypto
    .createHmac("sha256", key)
    .update(encoded)
    .digest();

  let providedSigBuf: Buffer;
  try {
    providedSigBuf = Buffer.from(providedSig, "base64url");
  } catch {
    return { ok: false };
  }

  if (providedSigBuf.length !== expectedSigBuf.length) {
    return { ok: false };
  }

  if (!crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)) {
    return { ok: false };
  }

  try {
    const json = Buffer.from(encoded, "base64url").toString("utf8");
    const parsed = JSON.parse(json) as T;
    if (!parsed || typeof parsed !== "object") {
      return { ok: false };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false };
  }
}

export function mintInviteToken(options: {
  secret: string;
  ttlMinutes: number;
  label?: string;
  nowMs?: number;
}): { token: string; payload: InviteTokenPayload; expiresAt: string } {
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const ttlSec = Math.max(60, Math.min(3600, Math.round(options.ttlMinutes * 60)));
  const cleanLabel = options.label?.trim().slice(0, 64) || undefined;

  const payload: InviteTokenPayload = {
    t: "invite",
    jti: crypto.randomBytes(16).toString("hex"),
    iat: nowSec,
    exp: nowSec + ttlSec,
    ...(cleanLabel ? { label: cleanLabel } : {}),
  };

  const key = deriveSubkey(options.secret, "tinytummy:invite:v1");
  const token = signPayload(payload, key);

  return {
    token,
    payload,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

export function verifyInviteToken(
  token: string,
  secret: string,
  nowMs: number = Date.now()
): TokenVerifyResult<InviteTokenPayload> {
  const key = deriveSubkey(secret, "tinytummy:invite:v1");
  const verified = verifySignedPayload<InviteTokenPayload>(token, key);
  if (!verified.ok) {
    return { ok: false, reason: "invalid" };
  }

  const p = verified.payload;
  if (
    p.t !== "invite" ||
    typeof p.jti !== "string" ||
    !p.jti ||
    typeof p.iat !== "number" ||
    typeof p.exp !== "number"
  ) {
    return { ok: false, reason: "invalid" };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (p.exp <= nowSec) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload: p };
}

export function mintSessionToken(options: {
  secret: string;
  ttlDays: number;
  epoch: string;
  revocationEpoch: number;
  sid?: string;
  nowMs?: number;
}): { token: string; payload: SessionTokenPayload } {
  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const ttlSec = Math.max(86400, Math.round(options.ttlDays * 86400));

  const payload: SessionTokenPayload = {
    t: "session",
    sid: options.sid || crypto.randomBytes(16).toString("hex"),
    iat: nowSec,
    exp: nowSec + ttlSec,
    epoch: options.epoch,
    rev: options.revocationEpoch,
  };

  const key = deriveSubkey(options.secret, "tinytummy:session:v1");
  const token = signPayload(payload, key);
  return { token, payload };
}

export function verifySessionToken(
  token: string,
  options: {
    secret: string;
    expectedEpoch: string;
    minRevocationEpoch: number;
    nowMs?: number;
  }
): TokenVerifyResult<SessionTokenPayload> {
  const key = deriveSubkey(options.secret, "tinytummy:session:v1");
  const verified = verifySignedPayload<SessionTokenPayload>(token, key);
  if (!verified.ok) {
    return { ok: false, reason: "invalid" };
  }

  const p = verified.payload;
  if (
    p.t !== "session" ||
    typeof p.sid !== "string" ||
    !p.sid ||
    typeof p.iat !== "number" ||
    typeof p.exp !== "number" ||
    typeof p.epoch !== "string" ||
    typeof p.rev !== "number"
  ) {
    return { ok: false, reason: "invalid" };
  }

  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (p.exp <= nowSec) {
    return { ok: false, reason: "expired" };
  }

  if (p.epoch !== options.expectedEpoch || p.rev < options.minRevocationEpoch) {
    return { ok: false, reason: "revoked" };
  }

  return { ok: true, payload: p };
}

export function verifyLegacyPasscode(
  provided: string,
  expected: string
): boolean {
  const a = provided.trim();
  const b = expected.trim();
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

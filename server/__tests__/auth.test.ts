import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import type { AIProvider } from "../ai/types.ts";
import { createApp } from "../app.ts";
import { AuthStore } from "../auth/store.ts";
import {
  mintInviteToken,
  mintSessionToken,
  verifyInviteToken,
  verifySessionToken,
} from "../auth/tokens.ts";
import { loadConfig } from "../config.ts";

const TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const mockAIProvider: AIProvider = {
  name: "gemini",
  models: ["mock-model"],
  async analyzeFood(input) {
    return {
      foodName: input.description || "Puree",
      calories: 120,
      waterMl: 80,
      confidence: 0.92,
      description: "Soft texture suitable for 6+ months.",
    };
  },
  async foodChat(input) {
    return `Advice for ${input.foodName}: ${input.question}`;
  },
};

async function startTestServer(
  env: Record<string, string>,
  extra?: { claimRateLimitMax?: number }
) {
  const config = loadConfig(env);
  const store = new AuthStore(config.auth.storePath);
  const { app } = createApp({
    config,
    store,
    aiProvider: mockAIProvider,
    claimRateLimitMax: extra?.claimRateLimitMax,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    store,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function extractCookiePair(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected Set-Cookie header");
  return setCookie.split(";")[0];
}

describe("HMAC invite & session tokens", () => {
  it("mints, verifies, rejects tampered, and rejects expired invite tokens", () => {
    const now = Date.now();
    const { token, payload } = mintInviteToken({
      secret: TEST_SECRET,
      ttlMinutes: 10,
      label: "Mom's iPhone",
      nowMs: now,
    });

    const valid = verifyInviteToken(token, TEST_SECRET, now + 30_000);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.payload.jti, payload.jti);
      assert.equal(valid.payload.label, "Mom's iPhone");
    }

    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    const tamperedRes = verifyInviteToken(tampered, TEST_SECRET, now + 30_000);
    assert.deepEqual(tamperedRes, { ok: false, reason: "invalid" });

    const wrongSecret = verifyInviteToken(token, "wrong-secret", now + 30_000);
    assert.deepEqual(wrongSecret, { ok: false, reason: "invalid" });

    const expired = verifyInviteToken(token, TEST_SECRET, now + 11 * 60 * 1000);
    assert.deepEqual(expired, { ok: false, reason: "expired" });
  });

  it("verifies session tokens and rejects revoked epochs", () => {
    const now = Date.now();
    const { token } = mintSessionToken({
      secret: TEST_SECRET,
      ttlDays: 365,
      epoch: "1",
      revocationEpoch: 0,
      nowMs: now,
    });

    const ok = verifySessionToken(token, {
      secret: TEST_SECRET,
      expectedEpoch: "1",
      minRevocationEpoch: 0,
      nowMs: now + 1000,
    });
    assert.equal(ok.ok, true);

    const revokedByEpoch = verifySessionToken(token, {
      secret: TEST_SECRET,
      expectedEpoch: "2",
      minRevocationEpoch: 0,
      nowMs: now + 1000,
    });
    assert.deepEqual(revokedByEpoch, { ok: false, reason: "revoked" });

    const revokedByRev = verifySessionToken(token, {
      secret: TEST_SECRET,
      expectedEpoch: "1",
      minRevocationEpoch: 1,
      nowMs: now + 1000,
    });
    assert.deepEqual(revokedByRev, { ok: false, reason: "revoked" });
  });
});

describe("Invite-only HTTP auth & API protection", () => {
  it("blocks unauthenticated AI calls, pairs via 1-time invite, prevents replay, and supports in-app family invites", async () => {
    const srv = await startTestServer({
      NODE_ENV: "production",
      AI_PROVIDER: "gemini",
      AI_API_KEY: "test-key",
      SESSION_SECRET: TEST_SECRET,
    });

    try {
      // 1. Health check is public
      const healthRes = await fetch(`${srv.baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const health = await healthRes.json();
      assert.equal(health.status, "ok");
      assert.equal(health.authMode, "invite");
      assert.equal(health.aiConfigured, true);

      // 2. Protected routes reject unauthenticated requests
      for (const route of [
        "/api/analyze-food",
        "/api/food-chat",
        "/api/gemini/food-chat",
        "/api/auth/invite",
      ]) {
        const res = await fetch(`${srv.baseUrl}${route}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: "apple puree", foodName: "apple", question: "safe?" }),
        });
        assert.equal(res.status, 401, `Expected 401 on ${route}`);
      }

      // 3. Mint an offline CLI invite and claim it
      const { token } = mintInviteToken({ secret: TEST_SECRET, ttlMinutes: 10 });
      const claimRes = await fetch(`${srv.baseUrl}/api/auth/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: `https://example.com/#invite=${token}` }),
      });
      assert.equal(claimRes.status, 200);
      const setCookie = claimRes.headers.get("set-cookie") || "";
      assert.match(setCookie, /tinytummy_session=/);
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Lax/i);
      const cookie = extractCookiePair(claimRes);

      // 4. Reusing the exact same invite link fails with 410 Gone
      const replayRes = await fetch(`${srv.baseUrl}/api/auth/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      assert.equal(replayRes.status, 410);

      // 5. Authenticated device can call analyze-food, food-chat, legacy alias, and mint family invite
      const analyzeRes = await fetch(`${srv.baseUrl}/api/analyze-food`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ description: "Mashed avocado" }),
      });
      assert.equal(analyzeRes.status, 200);
      const analysis = await analyzeRes.json();
      assert.equal(analysis.calories, 120);

      const chatAliasRes = await fetch(`${srv.baseUrl}/api/gemini/food-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ foodName: "Avocado", question: "Good for 7m?" }),
      });
      assert.equal(chatAliasRes.status, 200);
      const chatData = await chatAliasRes.json();
      assert.match(chatData.text, /Avocado/);

      // 6. Generate family invite from paired device and pair partner
      const inviteRes = await fetch(`${srv.baseUrl}/api/auth/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ label: "Partner iPhone" }),
      });
      assert.equal(inviteRes.status, 200);
      const inviteData = await inviteRes.json();
      assert.match(inviteData.inviteUrl, /#invite=/);

      const partnerClaim = await fetch(`${srv.baseUrl}/api/auth/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: inviteData.inviteUrl }),
      });
      assert.equal(partnerClaim.status, 200);
      const partnerCookie = extractCookiePair(partnerClaim);

      // 7. Revoke All immediately invalidates both devices
      const revokeRes = await fetch(`${srv.baseUrl}/api/auth/revoke-all`, {
        method: "POST",
        headers: { Cookie: cookie },
      });
      assert.equal(revokeRes.status, 200);

      const partnerAfterRevoke = await fetch(`${srv.baseUrl}/api/analyze-food`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: partnerCookie },
        body: JSON.stringify({ description: "Oatmeal" }),
      });
      assert.equal(partnerAfterRevoke.status, 401);
    } finally {
      await srv.close();
    }
  });

  it("persists paired devices and consumed invites across restarts when AUTH_STORE_PATH is set", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tinytummy-auth-"));
    const storePath = path.join(tmpDir, "auth.json");
    const env = {
      NODE_ENV: "production",
      AI_PROVIDER: "gemini",
      AI_API_KEY: "test-key",
      SESSION_SECRET: TEST_SECRET,
      AUTH_STORE_PATH: storePath,
    };

    const { token } = mintInviteToken({ secret: TEST_SECRET, ttlMinutes: 15 });
    let ownerCookie = "";
    let ownerSid = "";

    const srv1 = await startTestServer(env);
    try {
      const claimRes = await fetch(`${srv1.baseUrl}/api/auth/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, deviceLabel: "Dad's iPhone" }),
      });
      assert.equal(claimRes.status, 200);
      ownerCookie = extractCookiePair(claimRes);
      const claimData = await claimRes.json();
      ownerSid = claimData.deviceId;
    } finally {
      await srv1.close();
    }

    // Boot a brand new server instance pointing at the same auth.json file
    const srv2 = await startTestServer(env);
    try {
      // Consumed invite must still be rejected after restart
      const replayAfterRestart = await fetch(`${srv2.baseUrl}/api/auth/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      assert.equal(replayAfterRestart.status, 410);

      // Existing device still works and appears in /api/auth/devices
      const devRes = await fetch(`${srv2.baseUrl}/api/auth/devices`, {
        headers: { Cookie: ownerCookie },
      });
      assert.equal(devRes.status, 200);
      const devJson = await devRes.json();
      assert.equal(devJson.persistent, true);
      assert.equal(devJson.devices.length, 1);
      assert.equal(devJson.devices[0].label, "Dad's iPhone");

      // Individual device revocation blocks subsequent requests
      const delRes = await fetch(`${srv2.baseUrl}/api/auth/devices/${ownerSid}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      assert.equal(delRes.status, 200);

      const afterDel = await fetch(`${srv2.baseUrl}/api/auth/status`, {
        headers: { Cookie: ownerCookie },
      });
      const statusJson = await afterDel.json();
      assert.equal(statusJson.authenticated, false);
    } finally {
      await srv2.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("rate limits repeated failed claim attempts with 429", async () => {
    const srv = await startTestServer(
      {
        NODE_ENV: "production",
        AI_PROVIDER: "gemini",
        AI_API_KEY: "test-key",
        SESSION_SECRET: TEST_SECRET,
      },
      { claimRateLimitMax: 3 }
    );

    try {
      for (let i = 0; i < 3; i++) {
        const res = await fetch(`${srv.baseUrl}/api/auth/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: "bad.token" }),
        });
        assert.equal(res.status, 401);
      }

      const limited = await fetch(`${srv.baseUrl}/api/auth/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "bad.token" }),
      });
      assert.equal(limited.status, 429);
    } finally {
      await srv.close();
    }
  });

  it("fails closed (503) in production without SESSION_SECRET and opens when AUTH_MODE=none", async () => {
    const unconfiguredSrv = await startTestServer({
      NODE_ENV: "production",
      AI_PROVIDER: "gemini",
      AI_API_KEY: "test-key",
    });
    try {
      const res = await fetch(`${unconfiguredSrv.baseUrl}/api/analyze-food`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: "banana" }),
      });
      assert.equal(res.status, 503);
    } finally {
      await unconfiguredSrv.close();
    }

    const openSrv = await startTestServer({
      NODE_ENV: "production",
      AI_PROVIDER: "gemini",
      AI_API_KEY: "test-key",
      AUTH_MODE: "none",
    });
    try {
      const res = await fetch(`${openSrv.baseUrl}/api/analyze-food`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: "banana" }),
      });
      assert.equal(res.status, 200);
    } finally {
      await openSrv.close();
    }
  });

  it("silently migrates matching legacy passcodes to an HttpOnly session cookie only when LEGACY_PASSCODE or APP_PASSCODE is set", async () => {
    // 1. Disabled by default (404) when no legacy passcode is configured
    const noMigrationSrv = await startTestServer({
      NODE_ENV: "production",
      AI_PROVIDER: "gemini",
      AI_API_KEY: "test-key",
      SESSION_SECRET: TEST_SECRET,
    });
    try {
      const res = await fetch(`${noMigrationSrv.baseUrl}/api/auth/migrate-passcode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: "anything" }),
      });
      assert.equal(res.status, 404);
    } finally {
      await noMigrationSrv.close();
    }

    // 2. Enabled when APP_PASSCODE / LEGACY_PASSCODE is set: rejects wrong code, upgrades matching code to HttpOnly session cookie
    const migrationSrv = await startTestServer({
      NODE_ENV: "production",
      AI_PROVIDER: "gemini",
      AI_API_KEY: "test-key",
      SESSION_SECRET: TEST_SECRET,
      APP_PASSCODE: "family-v1-secret",
    });
    try {
      const wrongRes = await fetch(`${migrationSrv.baseUrl}/api/auth/migrate-passcode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: "wrong-code" }),
      });
      assert.equal(wrongRes.status, 401);

      const okRes = await fetch(`${migrationSrv.baseUrl}/api/auth/migrate-passcode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: "family-v1-secret" }),
      });
      assert.equal(okRes.status, 200);
      const body = await okRes.json();
      assert.equal(body.success, true);
      assert.equal(body.migrated, true);

      const cookie = extractCookiePair(okRes);
      const analyzeRes = await fetch(`${migrationSrv.baseUrl}/api/analyze-food`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ description: "Sweet potato puree" }),
      });
      assert.equal(analyzeRes.status, 200);
    } finally {
      await migrationSrv.close();
    }
  });
});

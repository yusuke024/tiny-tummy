import dotenv from "dotenv";
import express from "express";
import path from "node:path";
import { createApp } from "./server/app.ts";
import { mintInviteToken } from "./server/auth/tokens.ts";

dotenv.config({ quiet: true });

async function startServer() {
  const { app, config, store } = createApp();

  if (config.isProduction) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, "0.0.0.0", () => {
    console.log(`TinyTummy server running on http://0.0.0.0:${config.port}`);
    console.log(
      `  Auth mode:   ${config.auth.mode}${
        store.isPersistent() ? ` (persistent store: ${config.auth.storePath})` : " (stateless memory)"
      }`
    );
    console.log(
      `  AI provider: ${
        config.ai.configured
          ? `${config.ai.provider} (${config.ai.models.join(", ")})`
          : `NOT CONFIGURED — ${config.ai.configError}`
      }`
    );

    if (config.auth.mode === "unconfigured") {
      console.warn(
        "  [SECURITY] Running in production without SESSION_SECRET. All protected APIs are blocked (503). Set SESSION_SECRET or AUTH_MODE=none."
      );
    }

    if (
      config.auth.mode === "invite" &&
      config.auth.sessionSecret &&
      ((store.isPersistent() && !store.hasAnyDevices()) ||
        config.auth.printBootstrapInvite)
    ) {
      const { token, expiresAt } = mintInviteToken({
        secret: config.auth.sessionSecret,
        ttlMinutes: config.auth.inviteTtlMinutes,
        label: "Initial Owner Device",
      });
      const baseUrl = config.appUrl || `http://localhost:${config.port}`;
      console.log("\n  First-time one-time setup invite link:");
      console.log(`  ${baseUrl}/#invite=${token}`);
      console.log(`  (Expires at ${expiresAt} • single-use)\n`);
    }
  });
}

startServer().catch((err) => {
  console.error("Failed to start TinyTummy server:", err);
  process.exit(1);
});

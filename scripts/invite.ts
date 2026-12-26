import dotenv from "dotenv";
import readline from "node:readline";
import QRCode from "qrcode";
import { mintInviteToken } from "../server/auth/tokens.ts";

dotenv.config({ quiet: true });

interface CliArgs {
  url: string;
  ttl: number;
  label?: string;
  json: boolean;
  noQr: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    url: (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
    ttl: Number.parseInt(process.env.INVITE_TTL_MINUTES || "10", 10) || 10,
    json: false,
    noQr: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--no-qr") {
      args.noQr = true;
    } else if (arg === "--url" && argv[i + 1]) {
      args.url = argv[++i].trim().replace(/\/+$/, "");
    } else if (arg.startsWith("--url=")) {
      args.url = arg.slice("--url=".length).trim().replace(/\/+$/, "");
    } else if (arg === "--ttl" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed)) args.ttl = parsed;
    } else if (arg.startsWith("--ttl=")) {
      const parsed = Number.parseInt(arg.slice("--ttl=".length), 10);
      if (Number.isFinite(parsed)) args.ttl = parsed;
    } else if (arg === "--label" && argv[i + 1]) {
      args.label = argv[++i].trim();
    } else if (arg.startsWith("--label=")) {
      args.label = arg.slice("--label=".length).trim();
    }
  }

  args.ttl = Math.min(60, Math.max(1, args.ttl));
  return args;
}

function promptHiddenSecret(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(
        new Error(
          "SESSION_SECRET environment variable is required in non-interactive mode."
        )
      );
      return;
    }

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const mutableStdout = rl as unknown as {
      _writeToOutput: (s: string) => void;
    };
    const originalWrite = mutableStdout._writeToOutput.bind(rl);
    let muted = false;

    mutableStdout._writeToOutput = (str: string) => {
      if (!muted) {
        originalWrite(str);
      }
    };

    rl.question("Enter SESSION_SECRET (input hidden): ", (answer) => {
      muted = false;
      process.stdout.write("\n");
      rl.close();
      resolve(answer.trim());
    });
    muted = true;
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(`TinyTummy One-Time Invite Generator (offline HMAC)

Usage:
  npm run invite -- [options]

Options:
  --url <url>       Base URL of your TinyTummy deployment (default: $APP_URL or http://localhost:3000)
  --ttl <minutes>   Invite expiration in minutes, 1-60 (default: 10)
  --label <name>    Optional device label hint (e.g. "Mom's iPhone")
  --json            Output machine-readable JSON (ideal for scripts & agents)
  --no-qr           Do not render terminal QR code
  -h, --help        Show this help message

Environment:
  SESSION_SECRET    Required HMAC signing secret (same value configured on your server)
`);
    return;
  }

  let secret = (process.env.SESSION_SECRET || "").trim();
  if (!secret) {
    secret = await promptHiddenSecret();
  }

  if (!secret) {
    console.error("Error: SESSION_SECRET cannot be empty.");
    process.exit(1);
  }

  const { token, expiresAt } = mintInviteToken({
    secret,
    ttlMinutes: args.ttl,
    label: args.label,
  });

  const inviteUrl = `${args.url}/#invite=${token}`;

  if (args.json) {
    console.log(
      JSON.stringify(
        {
          url: inviteUrl,
          token,
          expiresAt,
          ttlMinutes: args.ttl,
        },
        null,
        2
      )
    );
    return;
  }

  console.log("\nTinyTummy One-Time Invite Link");
  console.log("==============================");
  console.log(`URL:        ${inviteUrl}`);
  console.log(`Expires at: ${expiresAt} (${args.ttl} min, single-use)`);
  if (args.label) {
    console.log(`Label:      ${args.label}`);
  }

  if (!args.noQr) {
    try {
      const qr = await QRCode.toString(inviteUrl, {
        type: "terminal",
        small: true,
      });
      console.log("\nScan QR code to pair:\n");
      console.log(qr);
    } catch {
      // Non-fatal if terminal QR fails
    }
  }
}

main().catch((err: any) => {
  console.error(err?.message || err);
  process.exit(1);
});

import { useState, FormEvent } from "react";
import {
  Lock,
  ShieldCheck,
  Sparkles,
  Link2,
  AlertCircle,
  CheckCircle2,
  Terminal,
  Smartphone,
} from "lucide-react";
import { motion } from "motion/react";

interface AuthGateProps {
  authMode: "invite" | "unconfigured";
  pendingInviteToken: string | null;
  persistentDevices: boolean;
  initialError?: string | null;
  onAuthenticated: () => void;
  onClearPendingInvite: () => void;
}

export default function AuthGate({
  authMode,
  pendingInviteToken,
  persistentDevices,
  initialError = null,
  onAuthenticated,
  onClearPendingInvite,
}: AuthGateProps) {
  const [manualInput, setManualInput] = useState("");
  const [deviceLabel, setDeviceLabel] = useState("");
  const [showManualInput, setShowManualInput] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const claimToken = async (rawToken: string) => {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      setError("Please paste an invite link or code.");
      return;
    }

    setIsClaiming(true);
    setError(null);

    let attempts = 0;
    const maxAttempts = 2;

    while (attempts < maxAttempts) {
      attempts++;
      try {
        const res = await fetch("/api/auth/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            token: trimmed,
            deviceLabel: deviceLabel.trim() || undefined,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
          // Strip invite fragment from address bar so it never lingers in history
          if (window.location.hash) {
            window.history.replaceState(
              {},
              document.title,
              window.location.pathname + window.location.search
            );
          }
          onClearPendingInvite();
          onAuthenticated();
          return;
        }

        if (res.status >= 400 && res.status < 500) {
          setError(
            data.error ||
              "This invite link is invalid, expired, or has already been used."
          );
          setIsClaiming(false);
          return;
        }

        if (attempts < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }

        setError(
          data.error ||
            "Server is waking up. Please wait a moment and try again."
        );
        setIsClaiming(false);
        return;
      } catch {
        if (attempts < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        setError(
          "Could not connect to the server. Please check your internet connection and try again."
        );
        setIsClaiming(false);
        return;
      }
    }

    setIsClaiming(false);
  };

  const handleClaimPending = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingInviteToken) return;
    await claimToken(pendingInviteToken);
  };

  const handleClaimManual = async (e: FormEvent) => {
    e.preventDefault();
    await claimToken(manualInput);
  };

  if (authMode === "unconfigured") {
    return (
      <div className="min-h-screen w-full bg-[#FFF9F5] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-[32px] max-w-md w-full shadow-xl border border-amber-200 p-6 sm:p-8 flex flex-col gap-5"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center shrink-0">
              <AlertCircle className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#3D3D3D] tracking-tight">
                Setup Required
              </h1>
              <p className="text-xs text-[#8C8C8C] font-semibold">
                TinyTummy is locked until authentication is configured.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <p className="font-bold text-slate-800">
              To protect your AI API key in production, set one of these
              environment variables on your server:
            </p>
            <ul className="list-disc ml-4 space-y-1.5">
              <li>
                <strong>Recommended (One-Time Invites):</strong> Set{" "}
                <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[11px] font-mono">
                  SESSION_SECRET
                </code>{" "}
                (generate with{" "}
                <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[11px] font-mono">
                  openssl rand -hex 32
                </code>
                ), then run{" "}
                <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[11px] font-mono">
                  npm run invite
                </code>
                .
              </li>
              <li>
                <strong>Private Network / Tailscale:</strong> Set{" "}
                <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[11px] font-mono">
                  AUTH_MODE=none
                </code>{" "}
                to disable app-level pairing.
              </li>
            </ul>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#FFF9F5] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="bg-white rounded-[32px] max-w-sm w-full shadow-xl border border-[#FCE6BD] overflow-hidden p-6 sm:p-8 flex flex-col items-center gap-5"
      >
        {pendingInviteToken ? (
          <>
            <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center shadow-sm relative shrink-0">
              <ShieldCheck className="h-8 w-8 text-emerald-600" />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-[#FFE8E0] rounded-full border-2 border-white flex items-center justify-center">
                <Sparkles className="w-3 h-3 text-[#FF8E72]" />
              </div>
            </div>

            <div className="text-center space-y-1.5">
              <h1 className="text-2xl font-black text-[#3D3D3D] tracking-tight">
                Pair This Device
              </h1>
              <p className="text-xs text-[#8C8C8C] font-semibold leading-relaxed">
                You received a single-use TinyTummy invite link. Tap below to
                securely connect this browser.
              </p>
            </div>

            <form onSubmit={handleClaimPending} className="w-full space-y-4">
              {persistentDevices && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-[#FF8E72]" />
                    Device Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={deviceLabel}
                    onChange={(e) => setDeviceLabel(e.target.value)}
                    placeholder="e.g. Mom's iPhone"
                    maxLength={64}
                    disabled={isClaiming}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-800 placeholder-slate-400"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-2xl text-[11px] text-red-700 leading-relaxed font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isClaiming}
                className="cursor-pointer w-full py-3.5 px-4 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white font-extrabold rounded-2xl text-sm tracking-wide shadow-md shadow-orange-500/15 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isClaiming ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Connecting Device...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Connect This Device</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.location.hash) {
                    window.history.replaceState(
                      {},
                      document.title,
                      window.location.pathname + window.location.search
                    );
                  }
                  setError(null);
                  onClearPendingInvite();
                }}
                className="cursor-pointer w-full text-center text-[11px] font-bold text-slate-400 hover:text-slate-600 transition-colors"
              >
                Use a different invite link
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="w-16 h-16 bg-[#FFE8E0] rounded-2xl flex items-center justify-center shadow-md relative shrink-0">
              <Lock className="h-7 w-7 text-[#FF8E72]" />
            </div>

            <div className="text-center space-y-1.5">
              <h1 className="text-2xl font-black text-[#3D3D3D] tracking-tight">
                TinyTummy Access
              </h1>
              <p className="text-xs text-[#8C8C8C] font-semibold leading-relaxed">
                This private tracker is unlocked using a single-use invite link
                or QR code.
              </p>
            </div>

            <div className="w-full bg-[#FFF9F5] border border-[#FFE8E0] rounded-2xl p-4 space-y-2.5 text-[11px] text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2">
                <Link2 className="w-4 h-4 text-[#FF8E72] shrink-0 mt-0.5" />
                <span>
                  <strong>Joining a family tracker?</strong> Ask a paired device
                  to open <strong>Settings → Family Access</strong> and generate
                  a 1-time invite link or QR code.
                </span>
              </div>
              <div className="flex items-start gap-2 pt-1.5 border-t border-[#FFE8E0]/80">
                <Terminal className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  <strong>Server owner?</strong> Run{" "}
                  <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-[10px]">
                    npm run invite
                  </code>{" "}
                  to mint a fresh 1-time link anytime.
                </span>
              </div>
            </div>

            {error && (
              <div className="w-full p-3 bg-red-50 border border-red-100 rounded-2xl text-[11px] text-red-700 leading-relaxed font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            {showManualInput ? (
              <form onSubmit={handleClaimManual} className="w-full space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Paste Invite Link or Token
                  </label>
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => {
                      setManualInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="https://.../#invite=... or token"
                    autoFocus
                    disabled={isClaiming}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#FF8E72] font-mono text-slate-800 placeholder-slate-400"
                  />
                </div>

                {persistentDevices && (
                  <input
                    type="text"
                    value={deviceLabel}
                    onChange={(e) => setDeviceLabel(e.target.value)}
                    placeholder="Device name (optional, e.g. Dad's iPhone)"
                    maxLength={64}
                    disabled={isClaiming}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-[#FF8E72] font-semibold text-slate-800 placeholder-slate-400"
                  />
                )}

                <button
                  type="submit"
                  disabled={isClaiming || !manualInput.trim()}
                  className="cursor-pointer w-full py-3 px-4 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white font-extrabold rounded-2xl text-xs sm:text-sm tracking-wide shadow-md shadow-orange-500/10 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isClaiming ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Verifying Invite...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Connect This Device</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowManualInput(true)}
                className="cursor-pointer w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-bold rounded-2xl text-xs transition-all flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Paste Invite Link Manually</span>
              </button>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import QRCode from "qrcode";
import {
  ShieldCheck,
  QrCode,
  Copy,
  Check,
  Share2,
  RefreshCw,
  LogOut,
  Trash2,
  Smartphone,
  Cpu,
  AlertCircle,
} from "lucide-react";

interface DeviceItem {
  sid: string;
  label: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
}

interface GeneratedInvite {
  inviteUrl: string;
  expiresAt: string;
  ttlMinutes: number;
  qrDataUrl: string;
}

interface FamilyAccessPanelProps {
  authMode: "invite" | "none" | "unconfigured";
  persistentDevices: boolean;
  currentDeviceId: string | null;
  aiProviderLabel: string;
  aiModel: string | null;
  aiThinkingLevel?: string | null;
  aiConfigured: boolean;
  onSignedOut: () => void;
}

function formatRemaining(expiresAtIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.parse(expiresAtIso) - nowMs) / 1000));
  if (diffSec <= 0) return "Expired";
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s left`;
}

export default function FamilyAccessPanel({
  authMode,
  persistentDevices,
  currentDeviceId,
  aiProviderLabel,
  aiModel,
  aiThinkingLevel = null,
  aiConfigured,
  onSignedOut,
}: FamilyAccessPanelProps) {
  const [invite, setInvite] = useState<GeneratedInvite | null>(null);
  const [inviteLabel, setInviteLabel] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  const loadDevices = useCallback(async () => {
    if (authMode !== "invite" || !persistentDevices) return;
    try {
      const res = await fetch("/api/auth/devices", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.devices)) {
          setDevices(data.devices);
        }
      }
    } catch {
      // Non-fatal in offline mode
    }
  }, [authMode, persistentDevices]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  // Countdown ticker while an invite QR/link is visible
  useEffect(() => {
    if (!invite) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [invite]);

  const handleGenerateInvite = async () => {
    setIsGenerating(true);
    setPanelError(null);
    setCopied(false);

    try {
      const res = await fetch("/api/auth/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          label: inviteLabel.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onSignedOut();
        return;
      }
      if (!res.ok || !data.inviteUrl) {
        throw new Error(data.error || "Failed to generate invite link.");
      }

      const qrDataUrl = await QRCode.toDataURL(data.inviteUrl, {
        width: 220,
        margin: 2,
        color: {
          dark: "#3D3D3D",
          light: "#FFFFFF",
        },
      });

      setInvite({
        inviteUrl: data.inviteUrl,
        expiresAt: data.expiresAt,
        ttlMinutes: data.ttlMinutes,
        qrDataUrl,
      });
      setNowMs(Date.now());
      setInviteLabel("");
    } catch (err: any) {
      setPanelError(err?.message || "Failed to generate invite link.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setPanelError("Could not copy automatically. Please copy the link manually.");
    }
  };

  const handleShareInvite = async () => {
    if (!invite || typeof navigator === "undefined" || !navigator.share) return;
    try {
      await navigator.share({
        title: "TinyTummy 1-Time Family Invite",
        text: `Join our TinyTummy baby tracker (single-use link, valid for ${invite.ttlMinutes} minutes):`,
        url: invite.inviteUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleRevokeDevice = async (sid: string) => {
    try {
      const res = await fetch(`/api/auth/devices/${encodeURIComponent(sid)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (res.ok) {
        if (sid === currentDeviceId) {
          onSignedOut();
          return;
        }
        setDevices((prev) => prev.filter((d) => d.sid !== sid));
      }
    } catch {
      setPanelError("Failed to revoke device.");
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // Ignore network errors on sign out
    }
    onSignedOut();
  };

  const handleRevokeAll = async () => {
    setIsRevoking(true);
    try {
      await fetch("/api/auth/revoke-all", {
        method: "POST",
        credentials: "same-origin",
      });
      onSignedOut();
    } catch {
      setPanelError("Failed to revoke devices.");
    } finally {
      setIsRevoking(false);
      setConfirmRevokeAll(false);
    }
  };

  const isExpired = invite ? Date.parse(invite.expiresAt) <= nowMs : false;

  return (
    <div id="settings_family_access_zone" className="pt-4 border-t border-[#FFE8E0] space-y-3">
      {/* Header + Status Badges */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-100 flex items-center justify-center">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <h4 className="font-bold text-[#3D3D3D] text-xs uppercase tracking-wider">
            Family Access & AI Engine
          </h4>
        </div>

        <span
          className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
            authMode === "invite"
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-slate-100 text-slate-600 border-slate-200"
          }`}
        >
          {authMode === "invite" ? "1-Time Invite Protected" : "Open Network Mode"}
        </span>
      </div>

      {/* Active AI Provider Badge */}
      <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 text-[11px]">
        <div className="flex items-center gap-2 text-slate-600 font-semibold min-w-0">
          <Cpu className="w-3.5 h-3.5 text-[#FF8E72] shrink-0" />
          <span className="truncate">
            {aiConfigured
              ? `${aiProviderLabel}${aiModel ? ` • ${aiModel}` : ""}${
                  aiThinkingLevel ? ` (${aiThinkingLevel})` : ""
                }`
              : "AI provider not configured"}
          </span>
        </div>
        <span
          className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
            aiConfigured
              ? "bg-emerald-100 text-emerald-700"
              : "bg-amber-100 text-amber-700"
          }`}
        >
          {aiConfigured ? "Ready" : "Setup"}
        </span>
      </div>

      {authMode === "invite" && (
        <>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Pair a partner or caregiver with a <strong>single-use, expiring link or QR code</strong>. Once claimed, the link stops working immediately.
          </p>

          {panelError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-semibold flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{panelError}</span>
            </div>
          )}

          {!invite ? (
            <div className="space-y-2">
              {persistentDevices && (
                <input
                  type="text"
                  value={inviteLabel}
                  onChange={(e) => setInviteLabel(e.target.value)}
                  placeholder="Optional device label (e.g. Partner's iPhone)"
                  maxLength={64}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#FF8E72] font-medium text-slate-700 placeholder-slate-400"
                />
              )}
              <button
                type="button"
                onClick={handleGenerateInvite}
                disabled={isGenerating}
                className="cursor-pointer w-full flex items-center justify-center gap-2 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white py-2.5 px-3 rounded-xl font-bold text-xs shadow-xs transition-all active:scale-[0.98] disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Minting 1-Time Invite...</span>
                  </>
                ) : (
                  <>
                    <QrCode className="w-4 h-4" />
                    <span>Generate 1-Time Invite Link</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="bg-[#FFF9F5] border border-[#FFE8E0] rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-[#FF8E72] uppercase tracking-wider">
                  Single-Use Pairing Code
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono ${
                    isExpired
                      ? "bg-red-100 text-red-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {formatRemaining(invite.expiresAt, nowMs)}
                </span>
              </div>

              <div className="flex justify-center">
                <div className="bg-white p-2.5 rounded-2xl border border-[#FFE8E0] shadow-xs">
                  <img
                    src={invite.qrDataUrl}
                    alt="One-Time Invite QR Code"
                    className={`w-40 h-40 ${isExpired ? "opacity-30 grayscale" : ""}`}
                  />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-[10px] font-mono text-slate-600 truncate select-all">
                {invite.inviteUrl}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  disabled={isExpired}
                  className="cursor-pointer flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-900 text-white py-2 px-3 rounded-xl font-bold text-xs transition-colors disabled:opacity-40"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>

                {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
                  <button
                    type="button"
                    onClick={handleShareInvite}
                    disabled={isExpired}
                    className="cursor-pointer flex items-center justify-center gap-1.5 bg-[#FF8E72] hover:bg-[#ff7b5a] text-white py-2 px-3 rounded-xl font-bold text-xs transition-colors disabled:opacity-40"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Link</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGenerateInvite}
                    disabled={isGenerating}
                    className="cursor-pointer flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 py-2 px-3 rounded-xl font-bold text-xs transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
                    <span>New Link</span>
                  </button>
                )}
              </div>

              <div className="flex justify-between items-center text-[10px] text-slate-400 pt-0.5">
                <span>Generated locally (no external QR service)</span>
                <button
                  type="button"
                  onClick={handleGenerateInvite}
                  disabled={isGenerating}
                  className="cursor-pointer text-[#FF8E72] hover:underline font-bold"
                >
                  Regenerate
                </button>
              </div>
            </div>
          )}

          {/* Persistent paired devices list */}
          {persistentDevices && devices.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Paired Devices ({devices.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {devices.map((d) => {
                  const isCurrent = d.sid === currentDeviceId;
                  return (
                    <div
                      key={d.sid}
                      className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/70 rounded-xl px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-700 truncate flex items-center gap-1.5">
                            <span>{d.label}</span>
                            {isCurrent && (
                              <span className="text-[9px] bg-emerald-100 text-emerald-700 px-1.5 py-0.2 rounded font-black">
                                This device
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] text-slate-400">
                            Active {new Date(d.lastSeenAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRevokeDevice(d.sid)}
                        className="cursor-pointer p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                        title="Revoke device"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sign Out & Revoke All */}
          <div className="pt-1 space-y-2">
            {confirmRevokeAll ? (
              <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 space-y-2">
                <p className="text-[10px] text-red-800 font-bold leading-relaxed">
                  Revoke all paired devices? You will need a fresh invite link (via{" "}
                  <code className="font-mono">npm run invite</code>) to sign back in.
                  {!persistentDevices &&
                    " Note: on stateless hosts like Cloud Run, also rotate SESSION_SECRET or bump SESSION_EPOCH to persist revocation across restarts."}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleRevokeAll}
                    disabled={isRevoking}
                    className="cursor-pointer flex-1 text-[10px] bg-red-600 hover:bg-red-700 text-white font-black py-1.5 rounded-lg"
                  >
                    {isRevoking ? "Revoking..." : "Yes, Revoke All"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRevokeAll(false)}
                    className="cursor-pointer flex-1 text-[10px] bg-white border border-slate-200 text-slate-600 font-bold py-1.5 rounded-lg"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="cursor-pointer inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 font-semibold transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out This Device</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevokeAll(true)}
                  className="cursor-pointer text-red-500 hover:text-red-700 font-bold transition-colors"
                >
                  Revoke All Devices
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

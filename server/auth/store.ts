import fs from "node:fs";
import path from "node:path";

export interface DeviceRecord {
  sid: string;
  label: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
}

interface PersistedAuthState {
  version: 1;
  revocationEpoch: number;
  consumedInvites: Record<string, number>;
  devices: Record<string, DeviceRecord>;
}

const TOUCH_THROTTLE_MS = 5 * 60 * 1000; // 5 minutes

export class AuthStore {
  private readonly filePath: string | null;
  private state: PersistedAuthState;

  constructor(filePath: string | null = null) {
    this.filePath = filePath ? path.resolve(filePath) : null;
    this.state = {
      version: 1,
      revocationEpoch: 0,
      consumedInvites: {},
      devices: {},
    };

    if (this.filePath) {
      this.loadFromDisk();
    }
  }

  isPersistent(): boolean {
    return this.filePath !== null;
  }

  getRevocationEpoch(): number {
    return this.state.revocationEpoch;
  }

  hasAnyDevices(): boolean {
    return Object.keys(this.state.devices).length > 0;
  }

  private pruneExpiredInvites(nowSec: number): boolean {
    let changed = false;
    for (const [jti, exp] of Object.entries(this.state.consumedInvites)) {
      if (exp <= nowSec) {
        delete this.state.consumedInvites[jti];
        changed = true;
      }
    }
    return changed;
  }

  isInviteConsumed(jti: string, nowMs: number = Date.now()): boolean {
    const nowSec = Math.floor(nowMs / 1000);
    if (this.pruneExpiredInvites(nowSec)) {
      this.saveToDisk();
    }
    return Object.prototype.hasOwnProperty.call(
      this.state.consumedInvites,
      jti
    );
  }

  /**
   * Atomically marks an invite jti as consumed.
   * Returns true if newly consumed, false if it was already used.
   */
  consumeInvite(
    jti: string,
    expSec: number,
    nowMs: number = Date.now()
  ): boolean {
    const nowSec = Math.floor(nowMs / 1000);
    this.pruneExpiredInvites(nowSec);

    if (
      Object.prototype.hasOwnProperty.call(this.state.consumedInvites, jti)
    ) {
      return false;
    }

    this.state.consumedInvites[jti] = expSec;
    this.saveToDisk();
    return true;
  }

  registerDevice(record: DeviceRecord): void {
    this.state.devices[record.sid] = record;
    this.saveToDisk();
  }

  isDeviceAllowed(sid: string): boolean {
    if (!this.filePath) {
      // In stateless mode (e.g. Cloud Run without disk), HMAC signature + epoch + rev checks govern validity.
      return true;
    }
    return Object.prototype.hasOwnProperty.call(this.state.devices, sid);
  }

  touchDevice(sid: string, nowMs: number = Date.now()): void {
    const existing = this.state.devices[sid];
    if (!existing) return;

    const lastMs = Date.parse(existing.lastSeenAt);
    if (!Number.isFinite(lastMs) || nowMs - lastMs >= TOUCH_THROTTLE_MS) {
      existing.lastSeenAt = new Date(nowMs).toISOString();
      this.saveToDisk();
    }
  }

  listDevices(): DeviceRecord[] {
    return Object.values(this.state.devices).sort((a, b) =>
      b.lastSeenAt.localeCompare(a.lastSeenAt)
    );
  }

  revokeDevice(sid: string): boolean {
    if (!Object.prototype.hasOwnProperty.call(this.state.devices, sid)) {
      return false;
    }
    delete this.state.devices[sid];
    this.saveToDisk();
    return true;
  }

  revokeAllDevices(): number {
    this.state.revocationEpoch += 1;
    this.state.devices = {};
    this.saveToDisk();
    return this.state.revocationEpoch;
  }

  private loadFromDisk(): void {
    if (!this.filePath) return;
    try {
      if (!fs.existsSync(this.filePath)) {
        return;
      }
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedAuthState>;
      if (parsed && typeof parsed === "object") {
        this.state = {
          version: 1,
          revocationEpoch:
            typeof parsed.revocationEpoch === "number"
              ? parsed.revocationEpoch
              : 0,
          consumedInvites:
            parsed.consumedInvites && typeof parsed.consumedInvites === "object"
              ? parsed.consumedInvites
              : {},
          devices:
            parsed.devices && typeof parsed.devices === "object"
              ? parsed.devices
              : {},
        };
      }
    } catch (err) {
      console.error(
        `[AuthStore] Failed to load auth state from ${this.filePath}:`,
        err
      );
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), {
        mode: 0o600,
      });
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error(
        `[AuthStore] Failed to persist auth state to ${this.filePath}:`,
        err
      );
    }
  }
}

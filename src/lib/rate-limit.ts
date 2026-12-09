import { isIP } from "node:net";

interface WindowEntry {
  timestamps: number[];
  blockedUntil: number;
}

const MAX_ENTRIES = 10_000;
const AUTH_WINDOW_MS = 5 * 60 * 1000;
const AUTH_LOCKOUT_MS = 10 * 60 * 1000;
const API_WINDOW_MS = 60 * 1000;

const globalRateStore = globalThis as unknown as {
  __pwcAuthFailures?: Map<string, WindowEntry>;
  __pwcApiRequests?: Map<string, number[]>;
};

const authFailures =
  globalRateStore.__pwcAuthFailures ??
  (globalRateStore.__pwcAuthFailures = new Map<string, WindowEntry>());

const apiRequests =
  globalRateStore.__pwcApiRequests ??
  (globalRateStore.__pwcApiRequests = new Map<string, number[]>());

function getTrustProxyMode(): "none" | "reverse-proxy" | "cloudflare" {
  const mode = (process.env.TRUST_PROXY || "none").trim().toLowerCase();
  if (mode === "cloudflare" || mode === "reverse-proxy") {
    return mode;
  }
  return "none";
}

function normalizeValidIp(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  // Handle IPv6 with brackets or IPv4:port if forwarded by a proxy
  if (candidate.startsWith("[") && candidate.includes("]")) {
    candidate = candidate.slice(1, candidate.indexOf("]"));
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.split(":")[0]!;
  }
  return isIP(candidate) !== 0 ? candidate : null;
}

export function getClientIp(request: Request): string {
  const trustMode = getTrustProxyMode();
  if (trustMode === "none") {
    return "unknown";
  }

  if (trustMode === "cloudflare") {
    const cf = normalizeValidIp(request.headers.get("cf-connecting-ip"));
    if (cf) return cf;
  }

  const realIp = normalizeValidIp(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const valid = normalizeValidIp(parts[i]);
      if (valid) return valid;
    }
  }

  return "unknown";
}

function pruneAuthFailuresIfNeeded(now: number): void {
  if (authFailures.size < MAX_ENTRIES) return;
  for (const [k, v] of authFailures) {
    const active = v.timestamps.some((t) => now - t < AUTH_WINDOW_MS);
    if (!active && v.blockedUntil <= now) {
      authFailures.delete(k);
    }
  }
  while (authFailures.size >= MAX_ENTRIES) {
    const oldestKey = authFailures.keys().next().value;
    if (oldestKey === undefined) break;
    authFailures.delete(oldestKey);
  }
}

function pruneApiRequestsIfNeeded(now: number): void {
  if (apiRequests.size < MAX_ENTRIES) return;
  for (const [k, list] of apiRequests) {
    const fresh = list.filter((t) => now - t < API_WINDOW_MS);
    if (fresh.length === 0) {
      apiRequests.delete(k);
    } else if (fresh.length !== list.length) {
      apiRequests.set(k, fresh);
    }
  }
  while (apiRequests.size >= MAX_ENTRIES) {
    const oldestKey = apiRequests.keys().next().value;
    if (oldestKey === undefined) break;
    apiRequests.delete(oldestKey);
  }
}

export function checkAuthLockout(ip: string): {
  blocked: boolean;
  retryAfterSec: number;
} {
  const entry = authFailures.get(ip);
  if (!entry) return { blocked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (entry.blockedUntil > now) {
    return {
      blocked: true,
      retryAfterSec: Math.ceil((entry.blockedUntil - now) / 1000),
    };
  }
  if (!entry.timestamps.some((t) => now - t < AUTH_WINDOW_MS)) {
    authFailures.delete(ip);
  }
  return { blocked: false, retryAfterSec: 0 };
}

export function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const maxFailures = 8;

  if (!authFailures.has(ip)) {
    pruneAuthFailuresIfNeeded(now);
  }

  const entry = authFailures.get(ip) || { timestamps: [], blockedUntil: 0 };
  entry.timestamps = entry.timestamps.filter((t) => now - t < AUTH_WINDOW_MS);
  entry.timestamps.push(now);

  if (entry.timestamps.length >= maxFailures) {
    entry.blockedUntil = now + AUTH_LOCKOUT_MS;
  }

  authFailures.set(ip, entry);
}

export function clearAuthFailures(ip: string): void {
  authFailures.delete(ip);
}

export function checkApiRateLimit(
  ip: string,
  limitPerMinute = 150
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (!apiRequests.has(ip)) {
    pruneApiRequestsIfNeeded(now);
  }
  const list = (apiRequests.get(ip) || []).filter(
    (t) => now - t < API_WINDOW_MS
  );
  if (list.length >= limitPerMinute) {
    apiRequests.set(ip, list);
    const oldest = list[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + API_WINDOW_MS - now) / 1000)),
    };
  }
  list.push(now);
  apiRequests.set(ip, list);
  return { allowed: true, retryAfterSec: 0 };
}

export function isIpAllowed(clientIp: string, allowedIpsRaw: string): boolean {
  const trimmed = allowedIpsRaw.trim();
  if (!trimmed) return true;

  const rules = trimmed
    .split(/[\s,;]+/)
    .map((r) => r.trim())
    .filter(Boolean);
  if (rules.length === 0) return true;

  // Fail closed when IP allowlist is configured but client IP is unknown or invalid
  if (clientIp === "unknown" || isIP(clientIp) === 0) {
    return false;
  }

  return rules.some((rule) => {
    if (rule === clientIp) return true;
    if (rule.endsWith(".*")) {
      return clientIp.startsWith(rule.slice(0, -1));
    }
    if (rule.endsWith(".")) {
      return clientIp.startsWith(rule);
    }
    return false;
  });
}

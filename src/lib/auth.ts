import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb, getSqlite } from "./db";
import { apiTokens, appSettings } from "./db/schema";
import {
  checkApiRateLimit,
  checkAuthLockout,
  getClientIp,
  isIpAllowed,
  recordAuthFailure,
} from "./rate-limit";
import type { TokenScope } from "@/types/console";
import { verifyOAuthAccessToken } from "./oauth";

export const SESSION_COOKIE_NAME = "pwc_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret) {
    if (envSecret.length >= 16) {
      return envSecret;
    }
    console.warn(
      "[security] AUTH_SECRET is shorter than 16 characters; using DB-persisted secret instead."
    );
  }

  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'auth_secret'")
    .get() as { value: string } | undefined;

  if (row?.value) {
    return row.value;
  }

  const generated = crypto.randomBytes(32).toString("hex");
  sqlite
    .prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('auth_secret', ?, ?)"
    )
    .run(generated, Date.now());
  return generated;
}

function getSessionVersion(): string {
  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'session_version'")
    .get() as { value: string } | undefined;

  if (row?.value) {
    return row.value;
  }

  const initial = crypto.randomBytes(8).toString("hex");
  sqlite
    .prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('session_version', ?, ?)"
    )
    .run(initial, Date.now());
  return initial;
}

function rotateSessionVersion(): string {
  const sqlite = getSqlite();
  const next = crypto.randomBytes(8).toString("hex");
  sqlite
    .prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('session_version', ?, ?)"
    )
    .run(next, Date.now());
  return next;
}

export function shouldUseSecureCookie(request: Request): boolean {
  const envSecure = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (envSecure === "true") return true;
  if (envSecure === "false") return false;

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === "https") return true;

  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(hashHex, "hex");
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

export function getAuthConfig(): {
  authEnabled: boolean;
  passwordManagedByEnv: boolean;
} {
  const envPassword = process.env.CONSOLE_PASSWORD?.trim();
  if (envPassword) {
    return { authEnabled: true, passwordManagedByEnv: true };
  }

  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'console_password_hash'")
    .get() as { value: string } | undefined;

  return {
    authEnabled: Boolean(row?.value),
    passwordManagedByEnv: false,
  };
}

export function verifyConsolePassword(candidate: string): boolean {
  const envPassword = process.env.CONSOLE_PASSWORD?.trim();
  if (envPassword) {
    // Fixed-length SHA-256 digests avoid leaking CONSOLE_PASSWORD length via timing
    const a = crypto.createHash("sha256").update(candidate).digest();
    const b = crypto.createHash("sha256").update(envPassword).digest();
    return crypto.timingSafeEqual(a, b);
  }

  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'console_password_hash'")
    .get() as { value: string } | undefined;

  if (!row?.value) return true;
  return verifyPasswordHash(candidate, row.value);
}

export function setConsolePassword(newPassword: string): void {
  const db = getDb();
  const now = Date.now();
  const trimmed = newPassword.trim();

  if (!trimmed) {
    db.delete(appSettings)
      .where(eq(appSettings.key, "console_password_hash"))
      .run();
    rotateSessionVersion();
    return;
  }

  const hashed = hashPassword(trimmed);
  const sqlite = getSqlite();
  sqlite
    .prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('console_password_hash', ?, ?)"
    )
    .run(hashed, now);
  rotateSessionVersion();
}

export function createSessionToken(): string {
  const secret = getAuthSecret();
  const version = getSessionVersion();
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = `${exp}.${version}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [expStr, version, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;

  const currentVersion = getSessionVersion();
  const verA = Buffer.from(version || "");
  const verB = Buffer.from(currentVersion);
  if (verA.length !== verB.length || !crypto.timingSafeEqual(verA, verB)) {
    return false;
  }

  const secret = getAuthSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${expStr}.${version}.${nonce}`)
    .digest("hex");

  const a = Buffer.from(sig || "");
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isBrowserAuthenticated(): Promise<boolean> {
  const { authEnabled } = getAuthConfig();
  if (!authEnabled) return true;
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(session);
}

export function hashApiToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateApiToken(): {
  rawToken: string;
  tokenPrefix: string;
  tokenHash: string;
} {
  // 256-bit high-entropy token
  const rawToken = `pwc_${crypto.randomBytes(32).toString("hex")}`;
  const tokenPrefix = `${rawToken.slice(0, 12)}...`;
  const tokenHash = hashApiToken(rawToken);
  return { rawToken, tokenPrefix, tokenHash };
}

export interface AuthResult {
  authenticated: boolean;
  mode: "token" | "session" | "open" | "none";
  actor: string;
  scope: TokenScope;
  tokenId?: string;
  clientIp: string;
  errorStatus?: number;
  errorMessage?: string;
  retryAfterSec?: number;
}

export async function authenticateRequest(
  request: Request
): Promise<AuthResult> {
  const clientIp = getClientIp(request);

  const rate = checkApiRateLimit(clientIp);
  if (!rate.allowed) {
    return {
      authenticated: false,
      mode: "none",
      actor: "",
      scope: "read",
      clientIp,
      errorStatus: 429,
      errorMessage: "Rate limit exceeded. Please slow down.",
      retryAfterSec: rate.retryAfterSec,
    };
  }

  // 1. Check Bearer token or x-api-key header first (used by AI Agents / MCP / scripts)
  const authHeader = request.headers.get("authorization");
  const apiKeyHeader = request.headers.get("x-api-key");

  if (authHeader !== null || apiKeyHeader !== null) {
    let candidateToken = "";
    if (authHeader !== null && authHeader.toLowerCase().startsWith("bearer ")) {
      candidateToken = authHeader.slice(7).trim();
    } else if (apiKeyHeader !== null) {
      candidateToken = apiKeyHeader.trim();
    }

    if (!candidateToken) {
      return {
        authenticated: false,
        mode: "none",
        actor: "",
        scope: "read",
        clientIp,
        errorStatus: 401,
        errorMessage: "Empty or malformed authorization token.",
      };
    }

    const lockout = checkAuthLockout(clientIp);
    if (lockout.blocked) {
      return {
        authenticated: false,
        mode: "none",
        actor: "",
        scope: "read",
        clientIp,
        errorStatus: 429,
        errorMessage: "Too many failed token attempts. Temporarily locked.",
        retryAfterSec: lockout.retryAfterSec,
      };
    }

    const db = getDb();
    const tokenHash = hashApiToken(candidateToken);
    const tokenRow = db
      .select()
      .from(apiTokens)
      .where(eq(apiTokens.tokenHash, tokenHash))
      .get();

    if (!tokenRow) {
      const oauthMatch = verifyOAuthAccessToken(candidateToken);
      if (oauthMatch?.ok) {
        return {
          authenticated: true,
          mode: "token",
          actor: oauthMatch.actor,
          scope: oauthMatch.scope,
          tokenId: oauthMatch.tokenId,
          clientIp,
        };
      }
      if (oauthMatch && !oauthMatch.ok && oauthMatch.expired) {
        return {
          authenticated: false,
          mode: "none",
          actor: oauthMatch.actor,
          scope: "read",
          tokenId: oauthMatch.tokenId,
          clientIp,
          errorStatus: 401,
          errorMessage: "OAuth access token has expired.",
        };
      }

      recordAuthFailure(clientIp);
      return {
        authenticated: false,
        mode: "none",
        actor: "",
        scope: "read",
        clientIp,
        errorStatus: 401,
        errorMessage: "Invalid API token.",
      };
    }

    if (tokenRow.expiresAt && tokenRow.expiresAt < Date.now()) {
      return {
        authenticated: false,
        mode: "none",
        actor: tokenRow.agentName || "agent",
        scope: "read",
        tokenId: tokenRow.id,
        clientIp,
        errorStatus: 401,
        errorMessage: "API token has expired.",
      };
    }

    if (!isIpAllowed(clientIp, tokenRow.allowedIps || "")) {
      return {
        authenticated: false,
        mode: "none",
        actor: tokenRow.agentName || "agent",
        scope: "read",
        tokenId: tokenRow.id,
        clientIp,
        errorStatus: 403,
        errorMessage: `IP address (${clientIp}) is not allowed for this token.`,
      };
    }

    db.update(apiTokens)
      .set({ lastUsedAt: Date.now() })
      .where(eq(apiTokens.id, tokenRow.id))
      .run();

    // Fail-closed scope handling
    const scope: TokenScope = tokenRow.scope === "write" ? "write" : "read";

    return {
      authenticated: true,
      mode: "token",
      actor: tokenRow.agentName || "agent",
      scope,
      tokenId: tokenRow.id,
      clientIp,
    };
  }

  // 2. Fall back to browser session cookie
  const { authEnabled } = getAuthConfig();
  if (!authEnabled) {
    return {
      authenticated: true,
      mode: "open",
      actor: "user",
      scope: "write",
      clientIp,
    };
  }

  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));

  let cookieVal: string | undefined;
  if (match) {
    try {
      cookieVal = decodeURIComponent(match.split("=").slice(1).join("="));
    } catch {
      cookieVal = undefined;
    }
  }

  if (verifySessionToken(cookieVal)) {
    return {
      authenticated: true,
      mode: "session",
      actor: "user",
      scope: "write",
      clientIp,
    };
  }

  return {
    authenticated: false,
    mode: "none",
    actor: "",
    scope: "read",
    clientIp,
    errorStatus: 401,
    errorMessage:
      "Unauthorized: provide a valid Bearer token or sign in to the console.",
  };
}

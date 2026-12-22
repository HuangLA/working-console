import crypto from "node:crypto";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { hashApiToken } from "./auth";
import { getDb, getSqlite } from "./db";
import { oauthClients, oauthCodes, oauthTokens } from "./db/schema";
import type {
  OAuthConnectionDTO,
  OAuthConnectionStatus,
  TokenScope,
} from "@/types/console";

export const OAUTH_ACCESS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const OAUTH_REFRESH_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days sliding
export const OAUTH_PREV_ACCESS_GRACE_MS = 5 * 60 * 1000; // 5 minutes grace window
export const OAUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OAUTH_SUPPORTED_SCOPES = ["mcp:read", "mcp:write"] as const;

export interface RegisteredOAuthClient {
  clientId: string;
  clientSecretHash: string | null;
  clientName: string;
  redirectUris: string[];
  grantTypes: string[];
  responseTypes: string[];
  tokenEndpointAuthMethod: string;
  scope: string;
  createdAt: number;
  lastUsedAt: number | null;
}

export class OAuthError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function oauthCorsHeaders(
  methods = "GET, POST, OPTIONS"
): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers":
      "Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id",
    "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
  };
}

export function oauthNoStoreHeaders(
  methods = "GET, POST, OPTIONS"
): Record<string, string> {
  return {
    ...oauthCorsHeaders(methods),
    "Cache-Control": "no-store",
    Pragma: "no-cache",
  };
}

export function getExternalOrigin(request: Request): string {
  const configured = process.env.PUBLIC_ORIGIN?.trim().replace(/\/+$/, "");
  if (configured) {
    return configured;
  }

  const parsed = new URL(request.url);
  const protoHeader = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const protocol =
    protoHeader === "https" || protoHeader === "http"
      ? protoHeader
      : parsed.protocol.replace(":", "");

  const hostHeader =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim() ||
    parsed.host;

  return `${protocol}://${hostHeader}`;
}

function sanitizeHeaderParam(value: string): string {
  return value.replace(/[\r\n"\\]/g, " ").trim();
}

export function buildWwwAuthenticate(
  request: Request,
  error?: string,
  errorDescription?: string
): string {
  const origin = getExternalOrigin(request);
  const parts = [
    `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
    `scope="mcp:read mcp:write"`,
  ];
  if (error) {
    parts.push(`error="${sanitizeHeaderParam(error)}"`);
  }
  if (errorDescription) {
    parts.push(`error_description="${sanitizeHeaderParam(errorDescription)}"`);
  }
  return parts.join(", ");
}

export function getProtectedResourceMetadata(request: Request) {
  const origin = getExternalOrigin(request);
  return {
    resource: `${origin}/api/mcp`,
    authorization_servers: [origin],
    scopes_supported: [...OAUTH_SUPPORTED_SCOPES],
    bearer_methods_supported: ["header"],
    resource_name: "Personal Working Console MCP",
    resource_documentation: `${origin}/`,
  };
}

export function getAuthorizationServerMetadata(request: Request) {
  const origin = getExternalOrigin(request);
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    revocation_endpoint: `${origin}/api/oauth/revoke`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: [
      "none",
      "client_secret_post",
      "client_secret_basic",
    ],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: [...OAUTH_SUPPORTED_SCOPES],
  };
}

export function validateRedirectUri(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;

  try {
    const url = new URL(trimmed);
    if (url.hash || url.username || url.password) return false;
    if (url.protocol === "https:") return true;
    if (url.protocol === "http:") {
      const host = url.hostname.toLowerCase();
      return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeScopes(rawScope?: string | null): string {
  const tokens = (rawScope || "")
    .split(/[\s,]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return "mcp:read mcp:write";
  }

  let wantsRead = false;
  let wantsWrite = false;

  for (const t of tokens) {
    if (t === "mcp:write" || t === "write") {
      wantsWrite = true;
      wantsRead = true;
    } else if (t === "mcp:read" || t === "read") {
      wantsRead = true;
    }
  }

  if (wantsWrite) return "mcp:read mcp:write";
  if (wantsRead) return "mcp:read";
  return "mcp:read mcp:write";
}

function clampScopeToAllowed(requested: string, allowed: string): string {
  const reqNorm = normalizeScopes(requested);
  const allowNorm = normalizeScopes(allowed);
  const allowWrite = allowNorm.includes("mcp:write");
  if (reqNorm.includes("mcp:write") && allowWrite) {
    return "mcp:read mcp:write";
  }
  return "mcp:read";
}

function pruneStaleOAuthRecords(now: number): void {
  const sqlite = getSqlite();
  sqlite
    .prepare("DELETE FROM oauth_codes WHERE expires_at < ?")
    .run(now - 60 * 60 * 1000);

  const countRow = sqlite
    .prepare("SELECT COUNT(*) as cnt FROM oauth_clients")
    .get() as { cnt: number } | undefined;

  if ((countRow?.cnt ?? 0) > 200) {
    sqlite
      .prepare(
        `DELETE FROM oauth_clients
         WHERE client_id NOT IN (
           SELECT client_id FROM oauth_clients
           ORDER BY COALESCE(last_used_at, created_at) DESC
           LIMIT 150
         )`
      )
      .run();
  }
}

export function registerOAuthClient(input: Record<string, unknown>) {
  const now = Date.now();
  pruneStaleOAuthRecords(now);

  const rawUris = input.redirect_uris;
  if (!Array.isArray(rawUris) || rawUris.length === 0 || rawUris.length > 10) {
    throw new OAuthError(
      "invalid_redirect_uri",
      "redirect_uris must be a non-empty array of valid HTTPS or localhost redirect URIs.",
      400
    );
  }

  const redirectUris: string[] = [];
  for (const uri of rawUris) {
    if (!validateRedirectUri(uri)) {
      throw new OAuthError(
        "invalid_redirect_uri",
        `Invalid redirect_uri: ${String(uri)}`,
        400
      );
    }
    const normalized = uri.trim();
    if (!redirectUris.includes(normalized)) {
      redirectUris.push(normalized);
    }
  }

  const rawName =
    typeof input.client_name === "string" && input.client_name.trim()
      ? input.client_name.trim().slice(0, 120)
      : "MCP Client";

  const authMethod =
    typeof input.token_endpoint_auth_method === "string" &&
    input.token_endpoint_auth_method.trim()
      ? input.token_endpoint_auth_method.trim()
      : "none";

  if (
    authMethod !== "none" &&
    authMethod !== "client_secret_post" &&
    authMethod !== "client_secret_basic"
  ) {
    throw new OAuthError(
      "invalid_client_metadata",
      `Unsupported token_endpoint_auth_method: ${authMethod}`,
      400
    );
  }

  const grantTypes =
    Array.isArray(input.grant_types) && input.grant_types.length > 0
      ? input.grant_types.map(String)
      : ["authorization_code", "refresh_token"];
  if (!grantTypes.includes("authorization_code")) {
    throw new OAuthError(
      "invalid_client_metadata",
      "grant_types must include authorization_code.",
      400
    );
  }

  const responseTypes =
    Array.isArray(input.response_types) && input.response_types.length > 0
      ? input.response_types.map(String)
      : ["code"];
  if (!responseTypes.includes("code")) {
    throw new OAuthError(
      "invalid_client_metadata",
      "response_types must include code.",
      400
    );
  }

  const scope = normalizeScopes(
    typeof input.scope === "string" ? input.scope : undefined
  );

  const clientId = `pwc_client_${crypto.randomBytes(16).toString("hex")}`;
  let clientSecret: string | undefined;
  let clientSecretHash: string | null = null;
  if (authMethod !== "none") {
    clientSecret = `pwc_sec_${crypto.randomBytes(24).toString("hex")}`;
    clientSecretHash = hashApiToken(clientSecret);
  }

  const db = getDb();
  db.insert(oauthClients)
    .values({
      clientId,
      clientSecretHash,
      clientName: rawName,
      redirectUris: JSON.stringify(redirectUris),
      grantTypes: JSON.stringify(grantTypes),
      responseTypes: JSON.stringify(responseTypes),
      tokenEndpointAuthMethod: authMethod,
      scope,
      createdAt: now,
      lastUsedAt: null,
    })
    .run();

  return {
    client_id: clientId,
    client_id_issued_at: Math.floor(now / 1000),
    ...(clientSecret
      ? { client_secret: clientSecret, client_secret_expires_at: 0 }
      : {}),
    client_name: rawName,
    redirect_uris: redirectUris,
    grant_types: grantTypes,
    response_types: responseTypes,
    token_endpoint_auth_method: authMethod,
    scope,
  };
}

export function getOAuthClient(
  clientId: string
): RegisteredOAuthClient | null {
  const trimmed = clientId.trim();
  if (!trimmed) return null;

  const db = getDb();
  const row = db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, trimmed))
    .get();

  if (!row) return null;

  const parseArr = (raw: string): string[] => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  };

  return {
    clientId: row.clientId,
    clientSecretHash: row.clientSecretHash,
    clientName: row.clientName,
    redirectUris: parseArr(row.redirectUris),
    grantTypes: parseArr(row.grantTypes),
    responseTypes: parseArr(row.responseTypes),
    tokenEndpointAuthMethod: row.tokenEndpointAuthMethod,
    scope: row.scope,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
  };
}

export function verifyClientSecret(
  client: RegisteredOAuthClient,
  candidateSecret?: string | null
): boolean {
  if (client.tokenEndpointAuthMethod === "none" && !client.clientSecretHash) {
    return true;
  }
  if (!client.clientSecretHash || !candidateSecret) return false;
  const candidateHash = Buffer.from(hashApiToken(candidateSecret));
  const storedHash = Buffer.from(client.clientSecretHash);
  if (candidateHash.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(candidateHash, storedHash);
}

export function isValidCodeChallenge(challenge: string): boolean {
  return /^[A-Za-z0-9\-_]{43,128}$/.test(challenge);
}

export function verifyPkceS256(verifier: string, challenge: string): boolean {
  if (!verifier || verifier.length < 43 || verifier.length > 128) {
    return false;
  }
  const expected = crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64url");
  const a = Buffer.from(expected);
  const b = Buffer.from(challenge);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createAuthorizationCode(input: {
  clientId: string;
  redirectUri: string;
  scope: string;
  resource?: string | null;
  codeChallenge: string;
  codeChallengeMethod: string;
}): string {
  if (input.codeChallengeMethod !== "S256") {
    throw new OAuthError(
      "invalid_request",
      "Only S256 code_challenge_method is supported.",
      400
    );
  }
  if (!isValidCodeChallenge(input.codeChallenge)) {
    throw new OAuthError(
      "invalid_request",
      "Invalid code_challenge format.",
      400
    );
  }

  const now = Date.now();
  const rawCode = `pwc_code_${crypto.randomBytes(24).toString("hex")}`;
  const codeHash = hashApiToken(rawCode);

  const db = getDb();
  db.insert(oauthCodes)
    .values({
      codeHash,
      clientId: input.clientId,
      redirectUri: input.redirectUri,
      scope: normalizeScopes(input.scope),
      resource: input.resource?.trim() || null,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: "S256",
      expiresAt: now + OAUTH_CODE_TTL_MS,
      usedAt: null,
      createdAt: now,
    })
    .run();

  return rawCode;
}

export function exchangeAuthorizationCode(input: {
  code: string;
  redirectUri: string;
  clientId?: string | null;
  clientSecret?: string | null;
  codeVerifier: string;
}) {
  const now = Date.now();
  const codeHash = hashApiToken(input.code.trim());
  const db = getDb();
  const sqlite = getSqlite();

  const codeRow = db
    .select()
    .from(oauthCodes)
    .where(eq(oauthCodes.codeHash, codeHash))
    .get();

  if (!codeRow) {
    throw new OAuthError(
      "invalid_grant",
      "Authorization code is invalid or expired.",
      400
    );
  }

  const resolvedClientId = input.clientId?.trim() || codeRow.clientId;
  if (resolvedClientId !== codeRow.clientId) {
    throw new OAuthError(
      "invalid_grant",
      "client_id does not match authorization code.",
      400
    );
  }

  const client = getOAuthClient(codeRow.clientId);
  if (!client) {
    throw new OAuthError("invalid_client", "Unknown client_id.", 401);
  }

  if (!verifyClientSecret(client, input.clientSecret)) {
    throw new OAuthError(
      "invalid_client",
      "Client authentication failed.",
      401
    );
  }

  if (codeRow.usedAt !== null) {
    throw new OAuthError(
      "invalid_grant",
      "Authorization code has already been used.",
      400
    );
  }

  if (codeRow.expiresAt < now) {
    throw new OAuthError(
      "invalid_grant",
      "Authorization code has expired.",
      400
    );
  }

  if (codeRow.redirectUri !== input.redirectUri) {
    throw new OAuthError(
      "invalid_grant",
      "redirect_uri does not match authorization request.",
      400
    );
  }

  if (!verifyPkceS256(input.codeVerifier, codeRow.codeChallenge)) {
    throw new OAuthError(
      "invalid_grant",
      "PKCE code_verifier verification failed.",
      400
    );
  }

  // Consume authorization code atomically to prevent concurrent replay
  const markUsed = sqlite
    .prepare(
      "UPDATE oauth_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL"
    )
    .run(now, codeHash);

  if (markUsed.changes !== 1) {
    throw new OAuthError(
      "invalid_grant",
      "Authorization code has already been used.",
      400
    );
  }

  const accessToken = `pwc_oat_${crypto.randomBytes(32).toString("hex")}`;
  const refreshToken = `pwc_ort_${crypto.randomBytes(32).toString("hex")}`;
  const tokenId = `otok_${crypto.randomBytes(8).toString("hex")}`;

  db.insert(oauthTokens)
    .values({
      id: tokenId,
      clientId: client.clientId,
      clientName: client.clientName,
      accessTokenHash: hashApiToken(accessToken),
      refreshTokenHash: hashApiToken(refreshToken),
      scope: codeRow.scope,
      resource: codeRow.resource,
      accessExpiresAt: now + OAUTH_ACCESS_TTL_MS,
      refreshExpiresAt: now + OAUTH_REFRESH_TTL_MS,
      revokedAt: null,
      lastUsedAt: now,
      createdAt: now,
    })
    .run();

  db.update(oauthClients)
    .set({ lastUsedAt: now })
    .where(eq(oauthClients.clientId, client.clientId))
    .run();

  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: Math.floor(OAUTH_ACCESS_TTL_MS / 1000),
    refresh_token: refreshToken,
    scope: codeRow.scope,
  };
}

export function refreshOAuthToken(input: {
  refreshToken: string;
  clientId?: string | null;
  clientSecret?: string | null;
  scope?: string | null;
}) {
  const now = Date.now();
  const refreshHash = hashApiToken(input.refreshToken.trim());
  const db = getDb();
  const sqlite = getSqlite();

  const tokenRow = db
    .select()
    .from(oauthTokens)
    .where(eq(oauthTokens.refreshTokenHash, refreshHash))
    .get();

  if (!tokenRow || tokenRow.revokedAt !== null) {
    throw new OAuthError(
      "invalid_grant",
      "Refresh token is invalid or revoked.",
      400
    );
  }

  if (tokenRow.refreshExpiresAt && tokenRow.refreshExpiresAt < now) {
    throw new OAuthError("invalid_grant", "Refresh token has expired.", 400);
  }

  if (input.clientId && input.clientId.trim() !== tokenRow.clientId) {
    throw new OAuthError(
      "invalid_grant",
      "client_id does not match refresh token.",
      400
    );
  }

  const client = getOAuthClient(tokenRow.clientId);
  if (!client) {
    throw new OAuthError("invalid_client", "Unknown client_id.", 401);
  }

  if (!verifyClientSecret(client, input.clientSecret)) {
    throw new OAuthError(
      "invalid_client",
      "Client authentication failed.",
      401
    );
  }

  const nextScope = input.scope
    ? clampScopeToAllowed(input.scope, tokenRow.scope)
    : tokenRow.scope;

  const nextAccessToken = `pwc_oat_${crypto.randomBytes(32).toString("hex")}`;
  const keptRefreshToken = input.refreshToken.trim();

  // Keep the existing refresh_token valid (sliding expiration) so clients like Google/Gemini
  // that may retry refreshes concurrently or retain the original refresh_token never lock out.
  // Stash the previous access token hash with a short grace window for in-flight requests.
  const updated = sqlite
    .prepare(
      `UPDATE oauth_tokens
       SET prev_access_token_hash = access_token_hash,
           prev_access_expires_at = ?,
           access_token_hash = ?,
           scope = ?,
           access_expires_at = ?,
           refresh_expires_at = ?,
           last_used_at = ?
       WHERE id = ? AND refresh_token_hash = ? AND revoked_at IS NULL`
    )
    .run(
      now + OAUTH_PREV_ACCESS_GRACE_MS,
      hashApiToken(nextAccessToken),
      nextScope,
      now + OAUTH_ACCESS_TTL_MS,
      now + OAUTH_REFRESH_TTL_MS,
      now,
      tokenRow.id,
      refreshHash
    );

  if (updated.changes !== 1) {
    throw new OAuthError(
      "invalid_grant",
      "Refresh token is invalid or revoked.",
      400
    );
  }

  db.update(oauthClients)
    .set({ lastUsedAt: now })
    .where(eq(oauthClients.clientId, client.clientId))
    .run();

  return {
    access_token: nextAccessToken,
    token_type: "Bearer",
    expires_in: Math.floor(OAUTH_ACCESS_TTL_MS / 1000),
    refresh_token: keptRefreshToken,
    scope: nextScope,
  };
}

export function revokeOAuthToken(rawToken: string): void {
  const trimmed = rawToken.trim();
  if (!trimmed) return;
  const h = hashApiToken(trimmed);
  const now = Date.now();
  const db = getDb();
  db.update(oauthTokens)
    .set({ revokedAt: now })
    .where(
      or(
        eq(oauthTokens.accessTokenHash, h),
        eq(oauthTokens.prevAccessTokenHash, h),
        eq(oauthTokens.refreshTokenHash, h)
      )
    )
    .run();
}

export function verifyOAuthAccessToken(rawToken: string):
  | {
      ok: true;
      tokenId: string;
      clientId: string;
      actor: string;
      scope: TokenScope;
    }
  | { ok: false; expired: true; tokenId: string; actor: string }
  | null {
  const trimmed = rawToken.trim();
  if (!trimmed) return null;
  const tokenHash = hashApiToken(trimmed);
  const now = Date.now();
  const db = getDb();

  const row = db
    .select()
    .from(oauthTokens)
    .where(
      and(
        eq(oauthTokens.accessTokenHash, tokenHash),
        isNull(oauthTokens.revokedAt)
      )
    )
    .get();

  if (!row) {
    const prevRow = db
      .select()
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.prevAccessTokenHash, tokenHash),
          isNull(oauthTokens.revokedAt)
        )
      )
      .get();

    if (!prevRow) return null;

    if (prevRow.prevAccessExpiresAt && prevRow.prevAccessExpiresAt >= now) {
      db.update(oauthTokens)
        .set({ lastUsedAt: now })
        .where(eq(oauthTokens.id, prevRow.id))
        .run();

      const scope: TokenScope = prevRow.scope.includes("mcp:write")
        ? "write"
        : "read";
      return {
        ok: true,
        tokenId: prevRow.id,
        clientId: prevRow.clientId,
        actor: prevRow.clientName || "oauth-agent",
        scope,
      };
    }

    return {
      ok: false,
      expired: true,
      tokenId: prevRow.id,
      actor: prevRow.clientName || "oauth-agent",
    };
  }

  if (row.accessExpiresAt < now) {
    return {
      ok: false,
      expired: true,
      tokenId: row.id,
      actor: row.clientName || "oauth-agent",
    };
  }

  db.update(oauthTokens)
    .set({ lastUsedAt: now })
    .where(eq(oauthTokens.id, row.id))
    .run();

  const scope: TokenScope = row.scope.includes("mcp:write") ? "write" : "read";

  return {
    ok: true,
    tokenId: row.id,
    clientId: row.clientId,
    actor: row.clientName || "oauth-agent",
    scope,
  };
}

export function listOAuthConnections(): OAuthConnectionDTO[] {
  const now = Date.now();
  const db = getDb();
  const clients = db.select().from(oauthClients).all();
  const clientMap = new Map(clients.map((c) => [c.clientId, c]));
  const rows = db.select().from(oauthTokens).all();

  rows.sort(
    (a, b) => (b.lastUsedAt ?? b.createdAt) - (a.lastUsedAt ?? a.createdAt)
  );

  return rows.map((row) => {
    const client = clientMap.get(row.clientId);
    let status: OAuthConnectionStatus = "active";
    if (row.revokedAt !== null) {
      status = "revoked";
    } else if (row.refreshExpiresAt && row.refreshExpiresAt < now) {
      status = "refresh_expired";
    } else if (row.accessExpiresAt < now) {
      status = "access_expired";
    }

    return {
      id: row.id,
      clientId: row.clientId,
      clientName: row.clientName || client?.clientName || "MCP Client",
      authMethod: client?.tokenEndpointAuthMethod || "none",
      scope: row.scope,
      resource: row.resource ?? null,
      status,
      accessExpiresAt: row.accessExpiresAt,
      refreshExpiresAt: row.refreshExpiresAt ?? null,
      revokedAt: row.revokedAt ?? null,
      lastUsedAt: row.lastUsedAt ?? null,
      createdAt: row.createdAt,
    };
  });
}

export function revokeOAuthConnection(id: string): boolean {
  const sqlite = getSqlite();
  const info = sqlite
    .prepare(
      "UPDATE oauth_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?"
    )
    .run(Date.now(), id);
  return info.changes > 0;
}

export function deleteOAuthConnection(id: string): boolean {
  const sqlite = getSqlite();
  const row = sqlite
    .prepare("SELECT client_id FROM oauth_tokens WHERE id = ?")
    .get(id) as { client_id: string } | undefined;
  if (!row) return false;

  sqlite.prepare("DELETE FROM oauth_tokens WHERE id = ?").run(id);
  const remaining = sqlite
    .prepare("SELECT COUNT(*) as cnt FROM oauth_tokens WHERE client_id = ?")
    .get(row.client_id) as { cnt: number };
  if (remaining.cnt === 0) {
    sqlite
      .prepare("DELETE FROM oauth_clients WHERE client_id = ?")
      .run(row.client_id);
  }
  return true;
}

export function cleanupExpiredOAuthTokens(): void {
  const now = Date.now();
  const db = getDb();
  db.delete(oauthCodes)
    .where(lt(oauthCodes.expiresAt, now - 24 * 60 * 60 * 1000))
    .run();
  void sql;
}

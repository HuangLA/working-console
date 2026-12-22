import { NextResponse } from "next/server";
import { authenticateRequest, type AuthResult } from "./auth";
import { recordAgentAudit } from "./console-service";
import { buildWwwAuthenticate } from "./oauth";
import { apiError } from "./validation";

export async function requireApiAuth(
  request: Request,
  requiredScope?: "read" | "write",
  options?: { skipAudit?: boolean }
): Promise<
  | { ok: true; auth: AuthResult }
  | { ok: false; response: ReturnType<typeof apiError> }
> {
  const auth = await authenticateRequest(request);
  const url = new URL(request.url);

  if (!auth.authenticated) {
    const authHeader = request.headers.get("authorization");
    const hasBearer = Boolean(
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
    );
    if (authHeader || request.headers.get("x-api-key")) {
      recordAgentAudit({
        tokenId: auth.tokenId ?? null,
        actor: auth.actor || "unknown",
        method: request.method,
        target: url.pathname,
        clientIp: auth.clientIp,
        statusCode: auth.errorStatus || 401,
      });
    }

    const res = NextResponse.json(
      {
        ok: false,
        error:
          auth.errorMessage ||
          "Unauthorized: provide a valid Bearer token or sign in to the console.",
      },
      { status: auth.errorStatus || 401 }
    );
    if ((auth.errorStatus || 401) === 401 && hasBearer) {
      res.headers.set(
        "WWW-Authenticate",
        buildWwwAuthenticate(request, "invalid_token", auth.errorMessage)
      );
    }
    if (auth.retryAfterSec) {
      res.headers.set("Retry-After", String(auth.retryAfterSec));
    }
    return { ok: false, response: res };
  }

  const effectiveRequired =
    requiredScope ??
    (request.method === "GET" || request.method === "HEAD" ? "read" : "write");

  if (effectiveRequired === "write" && auth.scope !== "write") {
    if (auth.mode === "token") {
      recordAgentAudit({
        tokenId: auth.tokenId ?? null,
        actor: auth.actor,
        method: request.method,
        target: url.pathname,
        clientIp: auth.clientIp,
        statusCode: 403,
      });
    }
    return {
      ok: false,
      response: apiError(
        "Forbidden: this API token has read-only scope.",
        403
      ),
    };
  }

  if (auth.mode === "token" && !options?.skipAudit) {
    recordAgentAudit({
      tokenId: auth.tokenId ?? null,
      actor: auth.actor,
      method: request.method,
      target: url.pathname,
      clientIp: auth.clientIp,
      statusCode: 200,
    });
  }

  return { ok: true, auth };
}

export async function requireSessionOnly(
  request: Request
): Promise<
  | { ok: true; auth: AuthResult }
  | { ok: false; response: ReturnType<typeof apiError> }
> {
  const auth = await authenticateRequest(request);
  if (!auth.authenticated || auth.mode === "token") {
    return {
      ok: false,
      response: apiError(
        "Forbidden: this action requires an interactive console session.",
        403
      ),
    };
  }
  return { ok: true, auth };
}

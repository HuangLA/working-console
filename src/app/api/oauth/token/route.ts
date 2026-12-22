import { NextResponse } from "next/server";
import { recordAgentAudit } from "@/lib/console-service";
import {
  exchangeAuthorizationCode,
  getOAuthClient,
  OAuthError,
  oauthNoStoreHeaders,
  refreshOAuthToken,
} from "@/lib/oauth";
import { getClientIp } from "@/lib/rate-limit";

async function parseTokenParams(
  request: Request
): Promise<Record<string, string> | null> {
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  const raw = await request.text().catch(() => "");

  if (ct.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
      }
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string") out[k] = v;
        else if (typeof v === "number" || typeof v === "boolean") {
          out[k] = String(v);
        }
      }
      return out;
    } catch {
      return null;
    }
  }

  const sp = new URLSearchParams(raw);
  const out: Record<string, string> = {};
  sp.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

function parseBasicClientAuth(request: Request): {
  clientId?: string;
  clientSecret?: string;
} {
  const auth = request.headers.get("authorization");
  if (!auth || !auth.toLowerCase().startsWith("basic ")) {
    return {};
  }
  try {
    const decoded = Buffer.from(auth.slice(6).trim(), "base64").toString(
      "utf8"
    );
    const idx = decoded.indexOf(":");
    if (idx === -1) return {};
    const rawId = decoded.slice(0, idx);
    const rawSecret = decoded.slice(idx + 1);
    const safeDecode = (val: string) => {
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    };
    return {
      clientId: safeDecode(rawId),
      clientSecret: safeDecode(rawSecret),
    };
  } catch {
    return {};
  }
}

export async function POST(request: Request) {
  const headers = oauthNoStoreHeaders("POST, OPTIONS");
  const params = await parseTokenParams(request);
  if (!params) {
    return NextResponse.json(
      {
        error: "invalid_request",
        error_description: "Malformed token request body.",
      },
      { status: 400, headers }
    );
  }

  const basic = parseBasicClientAuth(request);
  const clientId = basic.clientId || params.client_id || null;
  const clientSecret = basic.clientSecret || params.client_secret || null;
  const grantType = (params.grant_type || "").trim();
  const clientIp = getClientIp(request);
  const actorName = (clientId ? getOAuthClient(clientId)?.clientName : null) || "oauth";

  try {
    if (grantType === "authorization_code") {
      const code = params.code || "";
      const redirectUri = params.redirect_uri || "";
      const codeVerifier = params.code_verifier || "";

      if (!code || !redirectUri || !codeVerifier) {
        recordAgentAudit({
          tokenId: null,
          actor: actorName,
          method: "OAUTH",
          target: "oauth:code_failed:invalid_request",
          clientIp,
          statusCode: 400,
        });
        return NextResponse.json(
          {
            error: "invalid_request",
            error_description:
              "code, redirect_uri, and code_verifier are required.",
          },
          { status: 400, headers }
        );
      }

      const tokenPayload = exchangeAuthorizationCode({
        code,
        redirectUri,
        clientId,
        clientSecret,
        codeVerifier,
      });
      recordAgentAudit({
        tokenId: null,
        actor: actorName,
        method: "OAUTH",
        target: "oauth:code_exchange",
        clientIp,
        statusCode: 200,
      });
      return NextResponse.json(tokenPayload, { status: 200, headers });
    }

    if (grantType === "refresh_token") {
      const refreshToken = params.refresh_token || "";
      if (!refreshToken) {
        recordAgentAudit({
          tokenId: null,
          actor: actorName,
          method: "OAUTH",
          target: "oauth:refresh_failed:invalid_request",
          clientIp,
          statusCode: 400,
        });
        return NextResponse.json(
          {
            error: "invalid_request",
            error_description: "refresh_token is required.",
          },
          { status: 400, headers }
        );
      }

      const tokenPayload = refreshOAuthToken({
        refreshToken,
        clientId,
        clientSecret,
        scope: params.scope || null,
      });
      recordAgentAudit({
        tokenId: null,
        actor: actorName,
        method: "OAUTH",
        target: "oauth:refresh_token",
        clientIp,
        statusCode: 200,
      });
      return NextResponse.json(tokenPayload, { status: 200, headers });
    }

    recordAgentAudit({
      tokenId: null,
      actor: actorName,
      method: "OAUTH",
      target: "oauth:unsupported_grant_type",
      clientIp,
      statusCode: 400,
    });
    return NextResponse.json(
      {
        error: "unsupported_grant_type",
        error_description: `Unsupported grant_type: ${grantType || "(missing)"}`,
      },
      { status: 400, headers }
    );
  } catch (err) {
    if (err instanceof OAuthError) {
      const prefix =
        grantType === "refresh_token"
          ? "oauth:refresh_failed"
          : grantType === "authorization_code"
            ? "oauth:code_failed"
            : "oauth:error";
      recordAgentAudit({
        tokenId: null,
        actor: actorName,
        method: "OAUTH",
        target: `${prefix}:${err.code}`,
        clientIp,
        statusCode: err.status,
      });
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers }
      );
    }
    recordAgentAudit({
      tokenId: null,
      actor: actorName,
      method: "OAUTH",
      target: "oauth:server_error",
      clientIp,
      statusCode: 500,
    });
    return NextResponse.json(
      {
        error: "server_error",
        error_description: "Token endpoint error.",
      },
      { status: 500, headers }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: oauthNoStoreHeaders("POST, OPTIONS"),
  });
}

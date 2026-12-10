import { NextResponse } from "next/server";
import {
  OAuthError,
  oauthNoStoreHeaders,
  registerOAuthClient,
} from "@/lib/oauth";
import { checkApiRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const headers = oauthNoStoreHeaders("POST, OPTIONS");
  const clientIp = getClientIp(request);
  const rate = checkApiRateLimit(`oauth_reg:${clientIp}`, 30);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "invalid_client_metadata",
        error_description: "Too many client registration attempts.",
      },
      {
        status: 429,
        headers: { ...headers, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      {
        error: "invalid_client_metadata",
        error_description: "Invalid JSON request body.",
      },
      { status: 400, headers }
    );
  }

  try {
    const client = registerOAuthClient(body);
    return NextResponse.json(client, { status: 201, headers });
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers }
      );
    }
    return NextResponse.json(
      {
        error: "server_error",
        error_description: "Failed to register OAuth client.",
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

import { NextResponse } from "next/server";
import {
  createSessionToken,
  getAuthConfig,
  isBrowserAuthenticated,
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
  verifyConsolePassword,
} from "@/lib/auth";
import {
  createAuthorizationCode,
  getOAuthClient,
  isValidCodeChallenge,
  normalizeScopes,
  OAuthError,
} from "@/lib/oauth";
import {
  checkAuthLockout,
  clearAuthFailures,
  getClientIp,
  recordAuthFailure,
} from "@/lib/rate-limit";

export async function POST(request: Request) {
  const noStore = {
    "Cache-Control": "no-store",
    Pragma: "no-cache",
  };

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400, headers: noStore }
    );
  }

  const clientId = typeof body.clientId === "string" ? body.clientId.trim() : "";
  const redirectUri =
    typeof body.redirectUri === "string" ? body.redirectUri.trim() : "";
  const state = typeof body.state === "string" ? body.state : "";
  const codeChallenge =
    typeof body.codeChallenge === "string" ? body.codeChallenge.trim() : "";
  const codeChallengeMethod =
    typeof body.codeChallengeMethod === "string"
      ? body.codeChallengeMethod.trim()
      : "";
  const scope = typeof body.scope === "string" ? body.scope : "";
  const resource =
    typeof body.resource === "string" ? body.resource.trim() : null;
  const decision = body.decision === "approve" ? "approve" : "deny";
  const password = typeof body.password === "string" ? body.password : "";

  const client = getOAuthClient(clientId);
  if (!client || !client.redirectUris.includes(redirectUri)) {
    return NextResponse.json(
      { ok: false, error: "Invalid client_id or redirect_uri." },
      { status: 400, headers: noStore }
    );
  }

  if (codeChallengeMethod !== "S256" || !isValidCodeChallenge(codeChallenge)) {
    return NextResponse.json(
      { ok: false, error: "Invalid PKCE code_challenge or method." },
      { status: 400, headers: noStore }
    );
  }

  if (decision === "deny") {
    const target = new URL(redirectUri);
    target.searchParams.set("error", "access_denied");
    target.searchParams.set(
      "error_description",
      "The user denied the authorization request."
    );
    if (state) {
      target.searchParams.set("state", state);
    }
    return NextResponse.json(
      { ok: true, redirectUrl: target.toString() },
      { headers: noStore }
    );
  }

  const { authEnabled } = getAuthConfig();
  const alreadySignedIn = await isBrowserAuthenticated();
  let newlySignedIn = false;

  if (authEnabled && !alreadySignedIn) {
    const clientIp = getClientIp(request);
    const lockout = checkAuthLockout(clientIp);
    if (lockout.blocked) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many failed attempts. Try again in ${lockout.retryAfterSec}s.`,
        },
        {
          status: 429,
          headers: { ...noStore, "Retry-After": String(lockout.retryAfterSec) },
        }
      );
    }

    if (!password.trim() || !verifyConsolePassword(password)) {
      recordAuthFailure(clientIp);
      return NextResponse.json(
        { ok: false, error: "Incorrect console passcode." },
        { status: 401, headers: noStore }
      );
    }

    clearAuthFailures(clientIp);
    newlySignedIn = true;
  }

  try {
    const grantedScope = normalizeScopes(scope);
    const code = createAuthorizationCode({
      clientId: client.clientId,
      redirectUri,
      scope: grantedScope,
      resource,
      codeChallenge,
      codeChallengeMethod,
    });

    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    if (state) {
      target.searchParams.set("state", state);
    }

    const res = NextResponse.json(
      { ok: true, redirectUrl: target.toString() },
      { headers: noStore }
    );

    if (newlySignedIn) {
      res.cookies.set(SESSION_COOKIE_NAME, createSessionToken(), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
        secure: shouldUseSecureCookie(request),
      });
    }

    return res;
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.status, headers: noStore }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Failed to issue authorization code." },
      { status: 500, headers: noStore }
    );
  }
}

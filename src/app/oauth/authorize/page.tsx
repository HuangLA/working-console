import React from "react";
import { AlertTriangle } from "lucide-react";
import { getAuthConfig, isBrowserAuthenticated } from "@/lib/auth";
import {
  getOAuthClient,
  isValidCodeChallenge,
  normalizeScopes,
} from "@/lib/oauth";
import { OAuthConsentClient } from "@/components/oauth-consent-client";

export const dynamic = "force-dynamic";

function firstStr(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
}

function InvalidOAuthRequestCard({ message }: { message: string }) {
  return (
    <div className="surface-sidebar flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-7 shadow-sm">
        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-500">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <h1 className="font-editorial text-xl text-[var(--text-primary)]">
          无效的 OAuth 授权请求 / Invalid OAuth Request
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {message}
        </p>
      </div>
    </div>
  );
}

export default async function OAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const responseType = firstStr(sp.response_type).trim();
  const clientId = firstStr(sp.client_id).trim();
  const redirectUri = firstStr(sp.redirect_uri).trim();
  const state = firstStr(sp.state);
  const codeChallenge = firstStr(sp.code_challenge).trim();
  const codeChallengeMethod = firstStr(sp.code_challenge_method).trim() || "S256";
  const scope = normalizeScopes(firstStr(sp.scope));
  const resource = firstStr(sp.resource).trim();

  if (responseType !== "code") {
    return (
      <InvalidOAuthRequestCard message="response_type 必须为 code / response_type must be 'code'." />
    );
  }

  const client = getOAuthClient(clientId);
  if (!client) {
    return (
      <InvalidOAuthRequestCard message="未注册的客户端 client_id，请重试连接流程让客户端重新注册 / Unknown client_id." />
    );
  }

  if (!redirectUri || !client.redirectUris.includes(redirectUri)) {
    return (
      <InvalidOAuthRequestCard message="回调地址 redirect_uri 与已注册客户端不匹配，出于安全考虑已拒绝跳转 / redirect_uri mismatch." />
    );
  }

  if (codeChallengeMethod !== "S256" || !isValidCodeChallenge(codeChallenge)) {
    return (
      <InvalidOAuthRequestCard message="缺少或无效的 PKCE S256 参数 / Missing or invalid PKCE S256 code_challenge." />
    );
  }

  let callbackOrigin = redirectUri;
  try {
    callbackOrigin = new URL(redirectUri).origin;
  } catch {
    callbackOrigin = redirectUri;
  }

  const { authEnabled } = getAuthConfig();
  const initiallyAuthenticated = await isBrowserAuthenticated();

  return (
    <OAuthConsentClient
      clientId={client.clientId}
      clientName={client.clientName}
      redirectUri={redirectUri}
      callbackOrigin={callbackOrigin}
      state={state}
      codeChallenge={codeChallenge}
      codeChallengeMethod={codeChallengeMethod}
      initialScope={scope}
      resource={resource}
      authEnabled={authEnabled}
      initiallyAuthenticated={initiallyAuthenticated}
    />
  );
}

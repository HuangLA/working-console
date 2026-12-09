import { generateApiToken } from "@/lib/auth";
import { requireSessionOnly } from "@/lib/api-guard";
import { insertApiToken, listApiTokens } from "@/lib/console-service";
import { apiError, apiOk, createTokenSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  return apiOk(listApiTokens());
}

export async function POST(request: Request) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createTokenSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Invalid token request", 400, parsed.error.flatten());
  }

  const { rawToken, tokenPrefix, tokenHash } = generateApiToken();
  const expiresAt = parsed.data.expiresInDays
    ? Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
    : null;

  const created = insertApiToken({
    name: parsed.data.name,
    agentName: parsed.data.agentName,
    scope: parsed.data.scope,
    tokenPrefix,
    tokenHash,
    allowedIps: parsed.data.allowedIps || "",
    expiresAt,
  });

  return apiOk({ token: created, rawToken }, 201);
}

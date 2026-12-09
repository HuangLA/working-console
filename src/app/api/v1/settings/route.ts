import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  getAuthConfig,
  SESSION_COOKIE_NAME,
  setConsolePassword,
  shouldUseSecureCookie,
  verifyConsolePassword,
} from "@/lib/auth";
import { requireSessionOnly } from "@/lib/api-guard";
import { apiError, apiOk } from "@/lib/validation";

const updateSettingsSchema = z.object({
  password: z.string().max(200).optional(),
  currentPassword: z.string().max(200).optional(),
  disable: z.boolean().optional(),
});

export async function GET(request: Request) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  return apiOk(getAuthConfig());
}

export async function POST(request: Request) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  const { authEnabled, passwordManagedByEnv } = getAuthConfig();
  if (passwordManagedByEnv) {
    return apiError(
      "Password is managed by CONSOLE_PASSWORD environment variable.",
      400
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError("Invalid settings payload", 400, parsed.error.flatten());
  }

  const { password, currentPassword, disable } = parsed.data;

  // Verify existing password before modifying or disabling protection
  if (authEnabled) {
    if (!currentPassword || !verifyConsolePassword(currentPassword)) {
      return apiError("当前密码不正确", 401);
    }
  }

  if (disable === true) {
    setConsolePassword("");
  } else {
    const trimmed = password?.trim() ?? "";
    if (trimmed.length < 4) {
      return apiError("新密码长度至少需要 4 位", 400);
    }
    setConsolePassword(trimmed);
  }

  const config = getAuthConfig();
  const secure = shouldUseSecureCookie(request);

  const response = NextResponse.json({ ok: true, data: config });
  if (config.authEnabled) {
    response.cookies.set(SESSION_COOKIE_NAME, createSessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  } else {
    response.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 0,
    });
  }

  return response;
}

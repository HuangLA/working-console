import { NextResponse } from "next/server";
import {
  createSessionToken,
  getAuthConfig,
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
  verifyConsolePassword,
} from "@/lib/auth";
import {
  checkAuthLockout,
  clearAuthFailures,
  getClientIp,
  recordAuthFailure,
} from "@/lib/rate-limit";
import { apiError } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);
    const lockout = checkAuthLockout(clientIp);
    if (lockout.blocked) {
      return NextResponse.json(
        {
          ok: false,
          error: `尝试次数过多，请 ${lockout.retryAfterSec} 秒后再试`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(lockout.retryAfterSec) },
        }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      password?: string;
    };
    const { authEnabled } = getAuthConfig();

    if (authEnabled) {
      const password = typeof body.password === "string" ? body.password : "";
      if (!verifyConsolePassword(password)) {
        recordAuthFailure(clientIp);
        return apiError("密码错误，请重试", 401);
      }
    }

    clearAuthFailures(clientIp);
    const token = createSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request),
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return apiError("登录失败", 500);
  }
}

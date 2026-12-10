import { NextResponse } from "next/server";
import { oauthNoStoreHeaders, revokeOAuthToken } from "@/lib/oauth";

export async function POST(request: Request) {
  const headers = oauthNoStoreHeaders("POST, OPTIONS");
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  const raw = await request.text().catch(() => "");

  let token = "";
  if (ct.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed?.token === "string") {
        token = parsed.token;
      }
    } catch {
      token = "";
    }
  } else {
    const sp = new URLSearchParams(raw);
    token = sp.get("token") || "";
  }

  if (token) {
    revokeOAuthToken(token);
  }

  return NextResponse.json({}, { status: 200, headers });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: oauthNoStoreHeaders("POST, OPTIONS"),
  });
}

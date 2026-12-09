import { NextResponse } from "next/server";
import { getAuthConfig, isBrowserAuthenticated } from "@/lib/auth";

export async function GET() {
  const config = getAuthConfig();
  const authenticated = await isBrowserAuthenticated();
  return NextResponse.json({
    ok: true,
    data: {
      ...config,
      authenticated,
    },
  });
}

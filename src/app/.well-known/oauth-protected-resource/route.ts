import { NextResponse } from "next/server";
import {
  getProtectedResourceMetadata,
  oauthNoStoreHeaders,
} from "@/lib/oauth";

export async function GET(request: Request) {
  return NextResponse.json(getProtectedResourceMetadata(request), {
    headers: oauthNoStoreHeaders("GET, OPTIONS"),
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: oauthNoStoreHeaders("GET, OPTIONS"),
  });
}

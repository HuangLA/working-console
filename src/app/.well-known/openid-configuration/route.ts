import { NextResponse } from "next/server";
import {
  getAuthorizationServerMetadata,
  oauthNoStoreHeaders,
} from "@/lib/oauth";

export async function GET(request: Request) {
  return NextResponse.json(getAuthorizationServerMetadata(request), {
    headers: oauthNoStoreHeaders("GET, OPTIONS"),
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: oauthNoStoreHeaders("GET, OPTIONS"),
  });
}

import { NextResponse } from "next/server";
import { getSqlite } from "@/lib/db";

export async function GET() {
  try {
    getSqlite().prepare("SELECT 1").get();
    return NextResponse.json({
      ok: true,
      service: "personal-working-console",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: String(error) },
      { status: 500 }
    );
  }
}

import { requireApiAuth } from "@/lib/api-guard";
import { listActivity } from "@/lib/console-service";
import { apiOk } from "@/lib/validation";

export async function GET(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get("limit") || "60");
  const limit = Number.isFinite(limitParam)
    ? Math.max(1, Math.min(200, limitParam))
    : 60;

  return apiOk(listActivity(limit));
}

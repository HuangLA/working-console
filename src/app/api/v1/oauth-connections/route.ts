import { requireSessionOnly } from "@/lib/api-guard";
import { listOAuthConnections } from "@/lib/oauth";
import { apiOk } from "@/lib/validation";

export async function GET(request: Request) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  return apiOk(listOAuthConnections());
}

import { requireApiAuth } from "@/lib/api-guard";
import { getAgentContextSummary } from "@/lib/console-service";
import { apiOk } from "@/lib/validation";

export async function GET(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const context = getAgentContextSummary();
  return apiOk(context);
}

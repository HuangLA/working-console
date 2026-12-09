import { requireSessionOnly } from "@/lib/api-guard";
import { listAgentAuditLogs } from "@/lib/console-service";
import { apiOk } from "@/lib/validation";

export async function GET(request: Request) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  return apiOk(listAgentAuditLogs(50));
}

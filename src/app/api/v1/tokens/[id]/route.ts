import { requireSessionOnly } from "@/lib/api-guard";
import { revokeApiToken } from "@/lib/console-service";
import { apiError, apiOk } from "@/lib/validation";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const revoked = revokeApiToken(id);
  if (!revoked) return apiError("Token not found", 404);
  return apiOk({ revoked: true, id });
}

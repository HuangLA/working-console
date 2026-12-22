import { requireSessionOnly } from "@/lib/api-guard";
import {
  deleteOAuthConnection,
  revokeOAuthConnection,
} from "@/lib/oauth";
import { apiError, apiOk } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const revoked = revokeOAuthConnection(id);
  if (!revoked) {
    return apiError("OAuth connection not found", 404);
  }
  return apiOk({ revoked: true, id });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSessionOnly(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const deleted = deleteOAuthConnection(id);
  if (!deleted) {
    return apiError("OAuth connection not found", 404);
  }
  return apiOk({ deleted: true, id });
}

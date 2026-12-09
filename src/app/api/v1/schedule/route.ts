import { z } from "zod";
import { requireApiAuth } from "@/lib/api-guard";
import { getSchedule } from "@/lib/console-service";
import { apiError, apiOk } from "@/lib/validation";

const scheduleQuerySchema = z.object({
  mode: z.enum(["day", "month", "year"]).default("day"),
  key: z.string().trim().max(16).optional(),
});

export async function GET(request: Request) {
  const guard = await requireApiAuth(request);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const parsed = scheduleQuerySchema.safeParse({
    mode: searchParams.get("mode") || "day",
    key: searchParams.get("key") || undefined,
  });

  if (!parsed.success) {
    return apiError("Invalid schedule query", 400, parsed.error.flatten());
  }

  return apiOk(getSchedule(parsed.data.mode, parsed.data.key));
}

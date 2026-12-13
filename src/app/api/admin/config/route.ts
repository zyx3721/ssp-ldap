import { requireAdmin } from "@/server/auth/admin-session";
import { getAdminConfigView } from "@/server/config/store";
import { ok, withApi } from "@/server/http/response";

export const runtime = "nodejs";

export async function GET() {
  return withApi(async () => {
    await requireAdmin();
    return ok(await getAdminConfigView());
  });
}

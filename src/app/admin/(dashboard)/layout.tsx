import { redirect } from "next/navigation";

import { AdminMain } from "@/components/admin/admin-main";
import { AdminSessionActivity } from "@/components/admin/admin-session-activity";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { getAdminSession, hasAdminSessionCookie } from "@/server/auth/admin-session";
import { SESSION_ACTIVITY_PING_MS } from "@/server/config/session-ttl";
import { loadPublicConfig } from "@/server/services/public-config";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  let loggedIn = false;
  try {
    loggedIn = await getAdminSession();
  } catch {
    loggedIn = false;
  }

  if (!loggedIn) {
    let hadCookie = false;
    try {
      hadCookie = await hasAdminSessionCookie();
    } catch {
      hadCookie = false;
    }
    redirect(hadCookie ? "/admin/login?reason=expired" : "/admin/login");
  }

  const config = await loadPublicConfig();

  return (
    <div className="min-h-screen md:flex">
      <AdminSessionActivity intervalMs={SESSION_ACTIVITY_PING_MS} />
      <AdminSidebar iconUrl={config.branding.iconUrl} />
      <div className="min-w-0 flex-1">
        <AdminTopbar />
        <AdminMain>{children}</AdminMain>
      </div>
    </div>
  );
}

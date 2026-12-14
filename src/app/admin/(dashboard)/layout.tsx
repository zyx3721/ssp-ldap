import { redirect } from "next/navigation";

import { AdminMain } from "@/components/admin/admin-main";
import { AdminSessionActivity } from "@/components/admin/admin-session-activity";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { adminHref } from "@/lib/admin-path";
import { getAdminSession, hasAdminSessionCookie } from "@/server/auth/admin-session";
import { getAdminContextPath } from "@/server/config/context-path";
import { SESSION_ACTIVITY_PING_MS } from "@/server/config/session-ttl";
import { loadPublicConfig } from "@/server/services/public-config";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const contextPath = getAdminContextPath();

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
    redirect(adminHref(contextPath, hadCookie ? "/login?reason=expired" : "/login"));
  }

  const config = await loadPublicConfig();

  return (
    <div className="min-h-screen md:flex">
      <AdminSessionActivity intervalMs={SESSION_ACTIVITY_PING_MS} />
      <AdminSidebar iconUrl={config.branding.iconUrl} contextPath={contextPath} />
      <div className="min-w-0 flex-1">
        <AdminTopbar contextPath={contextPath} />
        <AdminMain contextPath={contextPath}>{children}</AdminMain>
      </div>
    </div>
  );
}

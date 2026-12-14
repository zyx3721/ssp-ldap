import { redirect } from "next/navigation";

import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Card } from "@/components/ui";
import { getAdminSession, hasAdminSessionCookie } from "@/server/auth/admin-session";
import { getAdminContextPath } from "@/server/config/context-path";
import { loadPublicConfig } from "@/server/services/public-config";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const contextPath = getAdminContextPath();

  let loggedIn = false;
  try {
    loggedIn = await getAdminSession();
  } catch {
    loggedIn = false;
  }

  if (loggedIn) redirect(contextPath);

  const { reason } = await searchParams;
  const sessionExpired = reason === "expired" || (await hasAdminSessionCookie());
  const config = await loadPublicConfig();

  return (
    <div className="relative flex min-h-screen items-center justify-center px-5 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <Card className="w-full max-w-md card-enter">
        <div className="px-6 py-8">
          <div className="mb-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.branding.iconUrl || "/default-icon.svg"}
              alt={config.branding.appName}
              className="mx-auto size-12 rounded-2xl object-contain"
            />
            <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              管理后台
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              请输入访问密钥以继续。
            </p>
          </div>
          <AdminLoginForm sessionExpired={sessionExpired} contextPath={contextPath} />
        </div>
      </Card>
    </div>
  );
}

import Link from "next/link";

import { Alert } from "@/components/ui";
import { ResetRequestForm } from "@/components/public/reset-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { loadPublicConfig } from "@/server/services/public-config";

export const dynamic = "force-dynamic";

export default async function ResetPage() {
  const config = await loadPublicConfig();

  return (
    <PublicShell
      appName={config.branding.appName}
      iconUrl={config.branding.iconUrl}
      backgroundUrl={config.branding.backgroundUrl}
      backgroundOpacity={config.branding.backgroundOpacity}
      footerText={config.branding.footerText}
    >
      {config.reset.enabled ? (
        <ResetRequestForm mailAddressUseLdap={config.reset.mailAddressUseLdap} />
      ) : (
        <div className="px-6 py-8">
          <Alert variant="warning">邮件重置功能当前未开启，请联系管理员。</Alert>
          <p className="mt-5 text-center text-sm">
            <Link href="/" className="font-medium text-blue-600 hover:text-blue-700">
              返回修改密码
            </Link>
          </p>
        </div>
      )}
    </PublicShell>
  );
}

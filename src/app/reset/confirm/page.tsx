import Link from "next/link";

import { Alert } from "@/components/ui";
import { ResetConfirmForm } from "@/components/public/reset-confirm-form";
import { PublicShell } from "@/components/public/public-shell";
import { parseResetToken } from "@/server/auth/reset-token";
import { loadPublicConfig } from "@/server/services/public-config";

export const dynamic = "force-dynamic";

export default async function ResetConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const config = await loadPublicConfig();

  let payload = null;
  if (token) {
    try {
      payload = parseResetToken(token);
    } catch {
      payload = null;
    }
  }

  return (
    <PublicShell
      appName={config.branding.appName}
      iconUrl={config.branding.iconUrl}
      backgroundUrl={config.branding.backgroundUrl}
      backgroundOpacity={config.branding.backgroundOpacity}
      footerText={config.branding.footerText}
      width="wide"
    >
      {token && payload ? (
        <ResetConfirmForm token={token} login={payload.login} policy={config.password} />
      ) : (
        <div className="px-6 py-8">
          <Alert variant="error">链接无效或已过期。请重新申请密码重置。</Alert>
          <p className="mt-5 text-center text-sm">
            <Link href="/reset" className="font-medium text-blue-600 hover:text-blue-700">
              重新申请
            </Link>
            <span className="mx-2 text-slate-300">|</span>
            <Link href="/" className="font-medium text-blue-600 hover:text-blue-700">
              返回首页
            </Link>
          </p>
        </div>
      )}
    </PublicShell>
  );
}

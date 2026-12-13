import { ChangePasswordForm } from "@/components/public/change-password-form";
import { PublicShell } from "@/components/public/public-shell";
import { loadPublicConfig } from "@/server/services/public-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const config = await loadPublicConfig();

  return (
    <PublicShell
      appName={config.branding.appName}
      iconUrl={config.branding.iconUrl}
      backgroundUrl={config.branding.backgroundUrl}
      backgroundOpacity={config.branding.backgroundOpacity}
      footerText={config.branding.footerText}
      width="wide"
    >
      <ChangePasswordForm policy={config.password} resetEnabled={config.reset.enabled} />
    </PublicShell>
  );
}

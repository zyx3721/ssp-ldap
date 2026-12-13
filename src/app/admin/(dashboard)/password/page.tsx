import { PasswordSettings } from "@/components/admin/password-settings";
import { PageHeader } from "@/components/ui";

export default function AdminPasswordPage() {
  return (
    <>
      <PageHeader
        title="密码规则"
        description="设置本地预检规则，减少无效请求；最终策略仍由 AD 域控制。"
      />
      <PasswordSettings />
    </>
  );
}

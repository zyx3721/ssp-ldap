import { SecuritySettings } from "@/components/admin/reset-settings";
import { PageHeader } from "@/components/ui";

export default function AdminResetPage() {
  return (
    <>
      <PageHeader
        title="限流与审计"
        description="配置公开接口与管理登录的限流参数，以及审计日志保留天数。"
      />
      <SecuritySettings />
    </>
  );
}

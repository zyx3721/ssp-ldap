import { AdSettings } from "@/components/admin/ad-settings";
import { PageHeader } from "@/components/ui";

export default function AdminAdPage() {
  return (
    <>
      <PageHeader
        title="AD 目录"
        description="配置域控连接、用户搜索、密码写入身份与 AD 行为选项。"
      />
      <AdSettings />
    </>
  );
}

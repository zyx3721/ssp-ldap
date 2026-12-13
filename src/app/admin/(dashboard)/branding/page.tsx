import { BrandingSettings } from "@/components/admin/branding-settings";
import { PageHeader } from "@/components/ui";

export default function AdminBrandingPage() {
  return (
    <>
      <PageHeader
        title="站点信息"
        description="配置公开页面标题、页脚与邮件模板中使用的站点名称。"
      />
      <BrandingSettings />
    </>
  );
}

import { MailSettings } from "@/components/admin/mail-settings";
import { PageHeader } from "@/components/ui";

export default function AdminMailPage() {
  return (
    <>
      <PageHeader
        title="邮件与找回密码"
        description="配置 SMTP、发件人、找回密码入口与重置/通知邮件模板。"
      />
      <MailSettings />
    </>
  );
}

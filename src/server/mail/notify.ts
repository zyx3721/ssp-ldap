import "server-only";

import type { Config } from "@/server/config/schema";
import type { Secrets } from "@/server/config/store";
import { isSmtpConfigured } from "@/server/config/store";
import { renderTemplate, renderTextEmailHtml } from "@/server/mail/templates";
import { sendMail } from "@/server/mail/transport";

export async function sendPasswordChangedMail(input: {
  config: Config;
  secrets: Secrets;
  login: string;
  mail: string | null;
}): Promise<void> {
  const { config, secrets, login, mail } = input;
  if (!config.smtp.notifyOnChange || !mail || !isSmtpConfigured(config, secrets)) {
    return;
  }

  const body = renderTemplate(config.smtp.changeBody, {
    login,
    appName: config.branding.appName,
  });

  await sendMail(config.smtp, secrets.smtpPassword ?? "", {
    to: mail,
    subject: config.smtp.changeSubject,
    text: body,
    html: renderTextEmailHtml(body),
  });
}

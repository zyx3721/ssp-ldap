import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

import type { SmtpConfig } from "@/server/config/schema";

export class MailError extends Error {
  readonly diagnostic: string;

  constructor(message: string, diagnostic: string) {
    super(message);
    this.name = "MailError";
    this.diagnostic = diagnostic;
  }
}

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

function createTransport(config: SmtpConfig, password: string): Transporter {
  if (!config.host.trim() || !config.fromEmail.trim()) {
    throw new MailError("邮件服务尚未配置", "SMTP host 或发件地址为空");
  }

  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.startTLS && !config.secure,
    auth: config.authUser
      ? {
          user: config.authUser,
          pass: password,
        }
      : undefined,
    tls: {
      rejectUnauthorized: config.rejectUnauthorized,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

export async function sendMail(
  config: SmtpConfig,
  password: string,
  message: MailMessage,
): Promise<void> {
  const transport = createTransport(config, password);
  try {
    await transport.sendMail({
      from: {
        name: config.fromName,
        address: config.fromEmail,
      },
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    });
  } catch (error) {
    const diagnostic = error instanceof Error ? error.message : String(error);
    throw new MailError("邮件发送失败", diagnostic);
  } finally {
    transport.close();
  }
}

export async function sendTestMail(
  config: SmtpConfig,
  password: string,
  recipient: string,
): Promise<void> {
  await sendMail(config, password, {
    to: recipient,
    subject: "自助密码服务测试邮件",
    text: "这是一封来自自助密码服务的测试邮件。收到本邮件说明 SMTP 配置可用。",
  });
}

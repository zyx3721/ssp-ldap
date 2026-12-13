import "server-only";

import type { SmtpConfig } from "@/server/config/schema";
import { audit } from "@/server/services/audit";
import { MailError, sendMail, type MailMessage } from "@/server/mail/transport";

export type ResetMailJob = {
  smtp: SmtpConfig;
  password: string;
  message: MailMessage;
  login: string;
  ip?: string;
  userAgent?: string;
};

const MAX_QUEUE_SIZE = 1000;
const queue: ResetMailJob[] = [];
let draining = false;

/** 异步发送重置邮件；返回 false 表示队列已满，由调用方记录失败审计。 */
export function enqueueResetMail(job: ResetMailJob): boolean {
  if (queue.length >= MAX_QUEUE_SIZE) return false;
  queue.push(job);
  scheduleDrain();
  return true;
}

function scheduleDrain(): void {
  if (draining) return;
  draining = true;
  setImmediate(() => void drain());
}

async function drain(): Promise<void> {
  try {
    while (queue.length > 0) {
      const job = queue.shift()!;
      try {
        await sendMail(job.smtp, job.password, job.message);
      } catch (error) {
        await audit({
          action: "password.reset_request",
          result: "failure",
          login: job.login,
          ip: job.ip,
          userAgent: job.userAgent,
          detail: {
            reason: "mail_send_failed",
            mailError: error instanceof MailError ? error.diagnostic : String(error),
          },
        });
      }
    }
  } finally {
    draining = false;
    if (queue.length > 0) scheduleDrain();
  }
}

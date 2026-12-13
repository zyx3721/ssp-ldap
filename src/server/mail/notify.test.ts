import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/mail/transport", () => ({
  sendMail: vi.fn(),
}));

import { sendPasswordChangedMail } from "@/server/mail/notify";
import { sendMail } from "@/server/mail/transport";
import { defaultConfig } from "@/server/config/schema";

describe("password changed mail", () => {
  it("同时发送纯文本和 HTML 版本", async () => {
    const config = defaultConfig();
    config.smtp.host = "smtp.example.com";
    config.smtp.fromEmail = "noreply@example.com";
    config.smtp.notifyOnChange = true;

    await sendPasswordChangedMail({
      config,
      secrets: { smtpPassword: "test-password" },
      login: "test2",
      mail: "test2@example.com",
    });

    expect(sendMail).toHaveBeenCalledWith(
      config.smtp,
      "test-password",
      expect.objectContaining({
        to: "test2@example.com",
        text: expect.stringContaining("test2"),
        html: expect.stringContaining("<!doctype html>"),
      }),
    );
  });
});

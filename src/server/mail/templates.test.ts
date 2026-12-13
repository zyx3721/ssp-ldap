import { describe, expect, it } from "vitest";

import { renderTemplate, renderTextEmailHtml } from "@/server/mail/templates";

describe("mail templates", () => {
  it("替换已知占位符", () => {
    expect(
      renderTemplate("您好 {login}，请在 {minutes} 分钟内重置：{url}", {
        login: "alice",
        minutes: 30,
        url: "https://example.com/reset",
      }),
    ).toBe("您好 alice，请在 30 分钟内重置：https://example.com/reset");
  });

  it("未知占位符保持原样", () => {
    expect(renderTemplate("hello {unknown}", {})).toBe("hello {unknown}");
  });

  it("文本转 HTML 时转义内容并生成可点击链接", () => {
    const html = renderTextEmailHtml(
      "您好 <b>test2</b>：\n请访问 https://example.com/reset?token=a&b=1。",
    );
    expect(html).toContain("&lt;b&gt;test2&lt;/b&gt;");
    expect(html).not.toContain("<b>test2</b>");
    expect(html).toContain(
      '<a href="https://example.com/reset?token=a&amp;b=1" style="color:#2563eb;text-decoration:underline;">https://example.com/reset?token=a&amp;b=1</a>。',
    );
  });

  it("只把 http(s) 地址转成链接", () => {
    expect(renderTextEmailHtml("javascript:alert(1)")).not.toContain("<a ");
  });
});

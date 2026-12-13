import "server-only";

export type TemplateData = Record<string, string | number>;

export function renderTemplate(template: string, data: TemplateData): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = data[key];
    return value === undefined ? match : String(value);
  });
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** 文本邮件转 HTML：保留换行、转义 HTML，并把 http(s) 地址变成可点击链接。 */
export function renderTextEmailHtml(text: string): string {
  const escaped = escapeHtml(text).replace(/https?:\/\/[^\s<]+/gi, (raw) => {
    const trailing = raw.match(/[),.;!?，。；！？]+$/)?.[0] ?? "";
    const url = trailing ? raw.slice(0, -trailing.length) : raw;
    return `<a href="${url}" style="color:#2563eb;text-decoration:underline;">${url}</a>${trailing}`;
  });

  return `<!doctype html>
<html lang="zh-CN">
  <body style="margin:0;padding:24px;background:#f8fafc;">
    <div style="max-width:640px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;color:#1e293b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;line-height:1.7;white-space:pre-wrap;">${escaped}</div>
  </body>
</html>`;
}

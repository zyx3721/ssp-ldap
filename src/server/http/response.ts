import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { ApiError } from "@/server/http/errors";

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data }, init);
}

type ZodIssue = ZodError["issues"][number];

/** 将 zod 默认的英文校验信息转换为中文；自定义 refine 文案保持原样。 */
function zodIssueMessage(issue: ZodIssue): string {
  switch (issue.code) {
    case "too_big":
      if (issue.origin === "string") return `长度不能超过 ${issue.maximum}`;
      if (issue.origin === "array" || issue.origin === "set" || issue.origin === "file") {
        return `最多允许 ${issue.maximum} 项`;
      }
      return `不能大于 ${issue.maximum}`;
    case "too_small":
      if (issue.origin === "string") return `长度不能少于 ${issue.minimum}`;
      if (issue.origin === "array" || issue.origin === "set" || issue.origin === "file") {
        return `至少需要 ${issue.minimum} 项`;
      }
      return `不能小于 ${issue.minimum}`;
    case "invalid_type":
      return issue.input === undefined ? "不能为空" : "格式不正确";
    case "invalid_format":
      return "格式不正确";
    case "invalid_union":
    case "invalid_key":
    case "invalid_element":
      return "格式不正确";
    case "invalid_value":
      return "取值不在允许范围内";
    case "unrecognized_keys":
      return "包含未知字段";
    case "not_multiple_of":
      return `必须是 ${issue.divisor} 的倍数`;
    case "custom":
      return issue.message || "格式不正确";
    default:
      return "格式不正确";
  }
}

/** 配置与表单字段的中文名称，用于拼出「最大长度不能大于 256」这类提示。 */
const FIELD_LABELS: Record<string, string> = {
  minLength: "最小长度",
  maxLength: "最大长度",
  minLower: "最少小写字母",
  minUpper: "最少大写字母",
  minDigit: "最少数字",
  minSpecial: "最少特殊字符",
  specialChars: "自定义特殊字符",
  forbiddenChars: "禁止字符",
  forbiddenWords: "禁止词",
  diffLogin: "不能与登录名相同",
  noReuse: "不能与旧密码相同",
  entropyCheck: "启用密码强度预检",
  minEntropy: "最低强度等级",
  enabled: "启用邮件重置",
  mailAddressUseLdap: "邮箱从 AD 读取",
  tokenTtlMinutes: "令牌有效期",
  obscureUserNotFound: "统一提示防枚举",
  forceChangeAfterReset: "重置后要求下次登录改密",
  changePerIp: "改密每 IP 次数",
  changePerLogin: "改密每登录名次数",
  changeWindowMinutes: "改密窗口",
  resetPerIp: "重置申请每 IP 次数",
  resetPerLogin: "重置申请每登录名次数",
  resetWindowMinutes: "重置申请窗口",
  adminLoginPerIp: "管理登录每 IP 失败次数",
  adminLoginWindowMinutes: "管理登录窗口",
  auditRetentionDays: "审计保留天数",
  appName: "站点名称",
  iconUrl: "站点图标",
  backgroundUrl: "背景图",
  backgroundOpacity: "背景透明度",
  footerText: "页脚说明",
  urls: "AD 地址",
  baseDN: "Base DN",
  bindDN: "绑定 DN",
  userFilter: "用户过滤器",
  bindPassword: "绑定密码",
  timeoutSeconds: "超时",
  caCert: "CA 证书",
  rejectUnauthorized: "校验 LDAPS 证书",
  startTLS: "使用 StartTLS",
  whoChangePassword: "修改密码写入身份",
  mailAttributes: "邮箱属性优先级",
  adForceUnlock: "改密后解锁账号",
  allowExpiredPassword: "允许过期密码改密",
  host: "SMTP 主机",
  port: "端口",
  secure: "隐式 TLS",
  authUser: "SMTP 用户名",
  fromEmail: "发件邮箱",
  fromName: "发件人名称",
  replyTo: "Reply-To",
  user: "用户名",
  password: "密码",
  from: "发件人",
  publicBaseUrl: "站点访问地址",
  resetSubject: "重置邮件主题",
  resetBody: "重置邮件正文",
  changeSubject: "改密通知主题",
  changeBody: "改密通知正文",
  testRecipient: "测试收件邮箱",
  notifyOnChange: "密码修改后发送通知",
  login: "登录名",
  oldPassword: "旧密码",
  newPassword: "新密码",
  confirmPassword: "确认新密码",
  token: "重置令牌",
  key: "访问密钥",
  email: "邮箱",
};

function fieldLabel(path: PropertyKey[]): string | undefined {
  for (let index = path.length - 1; index >= 0; index -= 1) {
    const segment = path[index];
    if (typeof segment === "string" && FIELD_LABELS[segment]) return FIELD_LABELS[segment];
  }
  return undefined;
}

export function fail(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.reason ? { reason: error.reason } : {}),
          ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
        },
      },
      {
        status: error.status,
        headers: error.retryAfterSeconds
          ? { "Retry-After": String(error.retryAfterSeconds) }
          : undefined,
      },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: "输入校验失败",
          issues: error.issues.map((issue) => {
            const message = zodIssueMessage(issue);
            const label =
              issue.code === "custom" || issue.code === "unrecognized_keys"
                ? undefined
                : fieldLabel(issue.path);
            return {
              path: issue.path.join("."),
              message: label ? `${label}${message}` : message,
            };
          }),
        },
      },
      { status: 400 },
    );
  }

  console.error("[api] 未处理异常", error);
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL_ERROR", message: "服务器内部错误" } },
    { status: 500 },
  );
}

export async function withApi(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    return fail(error);
  }
}

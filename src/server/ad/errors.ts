import "server-only";

export type AdErrorKind =
  | "connection"
  | "invalid-credentials"
  | "password-expired"
  | "account-locked"
  | "account-disabled"
  | "policy"
  | "not-found"
  | "ambiguous"
  | "unknown";

export class AdError extends Error {
  readonly kind: AdErrorKind;
  readonly dataCode?: string;
  readonly diagnostic?: string;

  constructor(
    kind: AdErrorKind,
    message: string,
    options?: { dataCode?: string; diagnostic?: string },
  ) {
    super(message);
    this.name = "AdError";
    this.kind = kind;
    this.dataCode = options?.dataCode;
    this.diagnostic = options?.diagnostic;
  }
}

const DATA_CODE_MESSAGES: Record<string, { kind: AdErrorKind; message: string }> = {
  "525": { kind: "not-found", message: "AD 中未找到该用户" },
  "52e": { kind: "invalid-credentials", message: "用户名或密码错误" },
  "530": { kind: "policy", message: "当前时间不允许修改密码" },
  "531": { kind: "policy", message: "当前环境不允许修改密码" },
  "532": { kind: "password-expired", message: "密码已过期，请先修改密码" },
  "533": { kind: "account-disabled", message: "账号已被禁用，请联系管理员" },
  "701": { kind: "account-disabled", message: "账号已过期，请联系管理员" },
  "773": { kind: "password-expired", message: "请先修改密码" },
  "775": { kind: "account-locked", message: "账号已被锁定，请联系管理员" },
  "2245": { kind: "policy", message: "不能使用近期用过的密码" },
  "2226": { kind: "policy", message: "密码不符合域策略" },
};

/** 常见 LDAP 结果码，用于把底层错误转成可操作的中文提示。 */
const RESULT_CODE_MESSAGES: Record<number, { kind: AdErrorKind; message: string }> = {
  1: { kind: "unknown", message: "AD 操作失败，请检查 Base DN、绑定 DN 与用户过滤器" },
  2: { kind: "unknown", message: "AD 请求格式不正确，请检查 Base DN 与用户过滤器" },
  3: { kind: "connection", message: "AD 查询超时，请检查网络与域控地址" },
  4: { kind: "ambiguous", message: "AD 用户查询结果过多，请细化用户过滤器" },
  8: { kind: "connection", message: "AD 要求使用加密连接，请启用 LDAPS 或 StartTLS" },
  11: { kind: "unknown", message: "AD 查询超出服务端限制" },
  16: { kind: "unknown", message: "AD 中不存在指定属性，请检查邮箱属性配置" },
  21: { kind: "unknown", message: "AD 属性语法不正确，请检查用户过滤器" },
  32: { kind: "not-found", message: "AD 中未找到指定对象，请检查 Base DN 与用户 DN" },
  34: { kind: "unknown", message: "Base DN 或服务账号 DN 格式不正确" },
  49: { kind: "invalid-credentials", message: "用户名或密码错误" },
  50: { kind: "unknown", message: "服务账号权限不足，请检查目标 OU 的委派权限" },
  51: { kind: "connection", message: "AD 服务繁忙，请稍后重试" },
  52: { kind: "connection", message: "AD 服务不可用，请稍后重试" },
  53: { kind: "unknown", message: "AD 拒绝执行该操作，请检查写入权限" },
};

function extractDataCode(message: string): string | undefined {
  const data = message.match(/\bdata\s+([0-9a-f]{3,4})\b/i);
  if (data?.[1]) return data[1].toLowerCase();
  const hex = message.match(/\b0000([0-9a-f]{4})\b/i);
  if (hex?.[1]) return hex[1].toLowerCase();
  return undefined;
}

function readCode(error: unknown): number | string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "number" || typeof code === "string") return code;
  return undefined;
}

export function mapAdError(error: unknown): AdError {
  if (error instanceof AdError) return error;

  const message = error instanceof Error ? error.message : String(error);
  const code = readCode(error);
  const dataCode = extractDataCode(message);

  if (/WILL_NOT_PERFORM|0000001F|unwilling to perform/i.test(message)) {
    return new AdError("connection", "AD 拒绝写入密码，请确认使用 LDAPS 或 StartTLS 加密连接", {
      dataCode,
      diagnostic: message,
    });
  }

  if (dataCode && DATA_CODE_MESSAGES[dataCode]) {
    const mapped = DATA_CODE_MESSAGES[dataCode];
    return new AdError(mapped.kind, mapped.message, { dataCode, diagnostic: message });
  }

  if (
    /unsupported protocol|ssl_choose_client_version|wrong version number|unknown protocol/i.test(
      message,
    )
  ) {
    return new AdError(
      "connection",
      "AD 域控仅支持旧版 TLS；请启用「兼容旧版 TLS」或升级域控启用 TLS 1.2",
      { dataCode, diagnostic: message },
    );
  }

  if (code === 49 || code === "49") {
    return new AdError("invalid-credentials", "用户名或密码错误", {
      dataCode,
      diagnostic: message,
    });
  }

  const numericCode =
    typeof code === "number" ? code : typeof code === "string" ? Number.parseInt(code, 10) : NaN;
  if (Number.isFinite(numericCode) && RESULT_CODE_MESSAGES[numericCode]) {
    const mapped = RESULT_CODE_MESSAGES[numericCode];
    return new AdError(mapped.kind, mapped.message, { dataCode, diagnostic: message });
  }

  if (
    /ECONNREFUSED|ECONNRESET|ETIMEDOUT|timeout|socket hang up|certificate|self.signed|unable to verify/i.test(
      message,
    )
  ) {
    return new AdError("connection", "无法连接 AD 域控，请检查地址、端口与证书", {
      dataCode,
      diagnostic: message,
    });
  }

  const detail = message.trim().replace(/\s+/g, " ").slice(0, 160);
  return new AdError("unknown", detail ? `AD 操作失败：${detail}` : "AD 操作失败", {
    dataCode,
    diagnostic: message,
  });
}

export function isInvalidCredentials(error: unknown): boolean {
  return error instanceof AdError && error.kind === "invalid-credentials";
}

import "server-only";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly reason?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    reason?: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.reason = reason;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const Errors = {
  badRequest(message: string, reason?: string): ApiError {
    return new ApiError(400, "INVALID_INPUT", message, reason);
  },
  unauthorized(message = "未登录或登录已失效"): ApiError {
    return new ApiError(401, "UNAUTHORIZED", message);
  },
  invalidCredentials(message = "用户名或密码错误"): ApiError {
    return new ApiError(401, "INVALID_CREDENTIALS", message);
  },
  forbidden(message = "没有访问权限"): ApiError {
    return new ApiError(403, "FORBIDDEN", message);
  },
  notFound(message = "资源不存在"): ApiError {
    return new ApiError(404, "NOT_FOUND", message);
  },
  conflict(message: string): ApiError {
    return new ApiError(409, "CONFLICT", message);
  },
  tooMany(message = "操作过于频繁，请稍后再试", retryAfterSeconds?: number): ApiError {
    return new ApiError(429, "RATE_LIMITED", message, undefined, retryAfterSeconds);
  },
  serviceUnavailable(message: string, code = "SERVICE_UNAVAILABLE"): ApiError {
    return new ApiError(503, code, message);
  },
  internal(message = "服务器内部错误"): ApiError {
    return new ApiError(500, "INTERNAL_ERROR", message);
  },
  configInvalid(message = "服务配置不完整，请联系管理员"): ApiError {
    return new ApiError(503, "CONFIG_INVALID", message);
  },
  policyViolation(message: string, reason: string): ApiError {
    return new ApiError(400, "PASSWORD_POLICY_VIOLATION", message, reason);
  },
  resetTokenInvalid(message = "链接无效或已过期"): ApiError {
    return new ApiError(400, "RESET_TOKEN_INVALID", message);
  },
  adUnavailable(message = "AD 服务暂时不可用，请联系管理员"): ApiError {
    return new ApiError(503, "AD_UNAVAILABLE", message);
  },
  mailUnavailable(message = "邮件服务暂时不可用，请联系管理员"): ApiError {
    return new ApiError(503, "MAIL_UNAVAILABLE", message);
  },
} as const;

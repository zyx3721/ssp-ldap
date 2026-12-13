import "server-only";

import { findUserByLogin, normalizeEmail, type AdUser } from "@/server/ad/user";
import { withServiceClient } from "@/server/ad/client";
import { resetPasswordAsService } from "@/server/ad/password";
import { AdError } from "@/server/ad/errors";
import { buildResetUrl, createResetToken, parseResetToken } from "@/server/auth/reset-token";
import { getRuntimeConfig, isAdConfigured, isSmtpConfigured } from "@/server/config/store";
import { ApiError, Errors } from "@/server/http/errors";
import { consume } from "@/server/http/rate-limit";
import { renderTemplate, renderTextEmailHtml } from "@/server/mail/templates";
import { sendMail, MailError } from "@/server/mail/transport";
import { sendPasswordChangedMail } from "@/server/mail/notify";
import { validatePassword, PASSWORD_POLICY_MESSAGE } from "@/server/password/policy";
import { audit } from "@/server/services/audit";

const RESET_GENERIC_MESSAGE = "如果用户信息正确，您将收到重置密码邮件";

export type ResetRequestInput = {
  login: string;
  email?: string;
  ip: string;
  userAgent?: string;
  origin: string;
};

export type ResetConfirmInput = {
  token: string;
  newPassword: string;
  confirmPassword: string;
  ip: string;
  userAgent?: string;
};

const loginLocks = new Map<string, Promise<unknown>>();
const usedTokens = new Map<string, number>();

function cleanupUsedTokens(now: number): void {
  for (const [jti, expiresAt] of usedTokens) {
    if (expiresAt <= now) usedTokens.delete(jti);
  }
}

function isTokenUsed(jti: string): boolean {
  const now = Date.now();
  cleanupUsedTokens(now);
  return usedTokens.has(jti);
}

function markTokenUsed(jti: string, expiresAtSeconds: number): void {
  usedTokens.set(jti, expiresAtSeconds * 1000);
  if (usedTokens.size > 5000) {
    cleanupUsedTokens(Date.now());
  }
}

async function withLoginLock<T>(login: string, task: () => Promise<T>): Promise<T> {
  const key = login.toLowerCase();
  const previous = loginLocks.get(key) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(task);
  loginLocks.set(key, current);
  try {
    return await current;
  } finally {
    if (loginLocks.get(key) === current) {
      loginLocks.delete(key);
    }
  }
}

function windowMs(minutes: number): number {
  return minutes * 60 * 1000;
}

function mapResetWriteError(error: unknown): ApiError {
  if (error instanceof AdError) {
    if (error.kind === "connection") return Errors.adUnavailable();
    if (error.kind === "policy" || error.kind === "unknown") {
      return Errors.policyViolation(error.message, "ad_policy");
    }
    if (error.kind === "account-locked" || error.kind === "account-disabled") {
      return Errors.forbidden(error.message);
    }
    return Errors.resetTokenInvalid();
  }
  return Errors.adUnavailable();
}

export async function requestPasswordReset(input: ResetRequestInput): Promise<{ message: string }> {
  const { config, secrets } = await getRuntimeConfig();

  if (!config.reset.enabled) {
    throw Errors.badRequest("邮件重置功能未开启");
  }
  if (!isAdConfigured(config, secrets)) {
    throw Errors.configInvalid("AD 尚未配置，请联系管理员");
  }
  if (!isSmtpConfigured(config, secrets)) {
    throw Errors.mailUnavailable();
  }

  const security = config.security;
  const ipLimit = consume(
    `reset:ip:${input.ip}`,
    security.resetPerIp,
    windowMs(security.resetWindowMinutes),
  );
  const loginLimit = consume(
    `reset:login:${input.login.toLowerCase()}`,
    security.resetPerLogin,
    windowMs(security.resetWindowMinutes),
  );

  if (!ipLimit.allowed || !loginLimit.allowed) {
    await audit({
      action: "password.reset_request",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: "rate_limited" },
    });
    throw Errors.tooMany();
  }

  let user: AdUser | null = null;
  try {
    user = await withServiceClient(
      { ...config.ad, bindPassword: secrets.adBindPassword ?? "" },
      (client) => findUserByLogin(client, config.ad, input.login),
    );
  } catch (error) {
    if (error instanceof AdError && error.kind === "connection") {
      throw Errors.adUnavailable();
    }
    if (error instanceof AdError && error.kind === "ambiguous") {
      await audit({
        action: "password.reset_request",
        result: "failure",
        login: input.login,
        ip: input.ip,
        userAgent: input.userAgent,
        detail: { reason: "ambiguous_user" },
      });
      if (config.reset.obscureUserNotFound) return { message: RESET_GENERIC_MESSAGE };
      throw Errors.badRequest("账号匹配到多个用户，请联系管理员");
    }
    throw Errors.adUnavailable();
  }

  let mail = user?.mail ?? null;

  if (!config.reset.mailAddressUseLdap) {
    if (!input.email?.trim()) {
      throw Errors.badRequest("邮箱地址不能为空");
    }
    const matched = user?.mails.find(
      (candidate) => normalizeEmail(candidate) === normalizeEmail(input.email ?? ""),
    );
    if (!matched) {
      if (!config.reset.obscureUserNotFound) {
        throw Errors.badRequest("邮箱与账号不匹配");
      }
      mail = null;
    } else {
      mail = matched;
    }
  }

  if (!user || !mail) {
    await audit({
      action: "password.reset_request",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: user ? "mail_mismatch_or_missing" : "user_not_found" },
    });

    if (!config.reset.obscureUserNotFound) {
      if (!user) throw Errors.notFound("用户不存在");
      throw Errors.badRequest("该账号没有可用的邮箱地址");
    }
    return { message: RESET_GENERIC_MESSAGE };
  }

  const token = createResetToken({
    login: user.login,
    pwdLastSet: user.pwdLastSet,
    ttlMinutes: config.reset.tokenTtlMinutes,
  });

  const baseUrl = config.smtp.publicBaseUrl.trim() || input.origin;
  const url = buildResetUrl(baseUrl, token);
  const body = renderTemplate(config.smtp.resetBody, {
    login: user.login,
    url,
    expiresMinutes: config.reset.tokenTtlMinutes,
    appName: config.branding.appName,
  });

  let mailSent = false;
  try {
    await sendMail(config.smtp, secrets.smtpPassword ?? "", {
      to: mail,
      subject: config.smtp.resetSubject,
      text: body,
      html: renderTextEmailHtml(body),
    });
    mailSent = true;
  } catch (error) {
    await audit({
      action: "password.reset_request",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: {
        reason: "mail_send_failed",
        mailError: error instanceof MailError ? error.diagnostic : String(error),
      },
    });
  }

  await audit({
    action: "password.reset_request",
    result: mailSent ? "success" : "failure",
    login: input.login,
    ip: input.ip,
    userAgent: input.userAgent,
    detail: { userFound: true, mailSent },
  });

  return { message: RESET_GENERIC_MESSAGE };
}

export async function confirmPasswordReset(input: ResetConfirmInput): Promise<void> {
  const { config, secrets } = await getRuntimeConfig();
  if (!isAdConfigured(config, secrets)) {
    throw Errors.configInvalid("AD 尚未配置，请联系管理员");
  }

  const security = config.security;
  const ipLimit = consume(
    `reset-confirm:ip:${input.ip}`,
    security.resetPerIp,
    windowMs(security.resetWindowMinutes),
  );
  if (!ipLimit.allowed) {
    throw Errors.tooMany();
  }

  const payload = parseResetToken(input.token);
  if (!payload || isTokenUsed(payload.jti)) {
    await audit({
      action: "password.reset",
      result: "failure",
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: "token_invalid_or_expired" },
    });
    throw Errors.resetTokenInvalid();
  }

  await withLoginLock(payload.login, async () => {
    let user: AdUser | null = null;
    try {
      user = await withServiceClient(
        { ...config.ad, bindPassword: secrets.adBindPassword ?? "" },
        (client) => findUserByLogin(client, config.ad, payload.login),
      );
    } catch (error) {
      if (error instanceof AdError && error.kind === "connection") {
        throw Errors.adUnavailable();
      }
      throw Errors.resetTokenInvalid();
    }

    if (!user || user.pwdLastSet !== payload.pwdLastSet) {
      await audit({
        action: "password.reset",
        result: "failure",
        login: payload.login,
        ip: input.ip,
        userAgent: input.userAgent,
        detail: { reason: user ? "pwd_last_set_changed" : "user_not_found" },
      });
      throw Errors.resetTokenInvalid();
    }

    const policyResult = validatePassword({
      password: input.newPassword,
      confirmPassword: input.confirmPassword,
      login: payload.login,
      policy: config.password,
    });

    if (!policyResult.ok) {
      await audit({
        action: "password.reset",
        result: "failure",
        login: payload.login,
        ip: input.ip,
        userAgent: input.userAgent,
        detail: { reason: policyResult.reason },
      });
      throw Errors.policyViolation(PASSWORD_POLICY_MESSAGE, policyResult.reason);
    }

    try {
      await resetPasswordAsService(
        { ...config.ad, bindPassword: secrets.adBindPassword ?? "" },
        user.dn,
        input.newPassword,
        {
          forceChange: config.reset.forceChangeAfterReset,
          unlock: config.ad.adForceUnlock,
        },
      );
    } catch (error) {
      const adError = error instanceof AdError ? error : null;
      await audit({
        action: "password.reset",
        result: "failure",
        login: payload.login,
        ip: input.ip,
        userAgent: input.userAgent,
        detail: { reason: "ad_write_failed", adKind: adError?.kind, adCode: adError?.dataCode },
      });
      throw mapResetWriteError(error);
    }

    await audit({
      action: "password.reset",
      result: "success",
      login: payload.login,
      ip: input.ip,
      userAgent: input.userAgent,
    });

    // 单实例内立即防重放；跨实例/重启后仍由 AD pwdLastSet 变化兜底。
    markTokenUsed(payload.jti, payload.exp);

    try {
      await sendPasswordChangedMail({
        config,
        secrets,
        login: payload.login,
        mail: user.mail,
      });
    } catch (error) {
      await audit({
        action: "password.reset",
        result: "success",
        login: payload.login,
        ip: input.ip,
        userAgent: input.userAgent,
        detail: {
          mailError: error instanceof MailError ? error.diagnostic : String(error),
        },
      });
    }
  });
}

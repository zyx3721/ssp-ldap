import "server-only";

import { findUserByLogin, type AdUser } from "@/server/ad/user";
import { withServiceClient } from "@/server/ad/client";
import {
  changePasswordAsUser,
  resetPasswordAsService,
  unlockAccountAsService,
  verifyUserPassword,
} from "@/server/ad/password";
import { AdError } from "@/server/ad/errors";
import { getRuntimeConfig, isAdConfigured } from "@/server/config/store";
import { ApiError, Errors } from "@/server/http/errors";
import { consume } from "@/server/http/rate-limit";
import { validatePassword, PASSWORD_POLICY_MESSAGE } from "@/server/password/policy";
import { audit } from "@/server/services/audit";
import { sendPasswordChangedMail } from "@/server/mail/notify";
import { MailError } from "@/server/mail/transport";

export type ChangePasswordInput = {
  login: string;
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
  ip: string;
  userAgent?: string;
};

function windowMs(minutes: number): number {
  return minutes * 60 * 1000;
}

function mapAdToApiError(error: unknown): ApiError {
  if (error instanceof AdError) {
    if (error.kind === "connection") {
      return Errors.adUnavailable();
    }
    if (error.kind === "policy" || error.kind === "unknown") {
      return new ApiError(400, "PASSWORD_CHANGE_FAILED", error.message);
    }
    if (error.kind === "account-locked" || error.kind === "account-disabled") {
      return Errors.forbidden(error.message);
    }
    return Errors.invalidCredentials();
  }
  return Errors.adUnavailable();
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  const { config, secrets } = await getRuntimeConfig();

  const security = config.security;
  const ipLimit = consume(
    `change:ip:${input.ip}`,
    security.changePerIp,
    windowMs(security.changeWindowMinutes),
  );
  const loginLimit = consume(
    `change:login:${input.login.toLowerCase()}`,
    security.changePerLogin,
    windowMs(security.changeWindowMinutes),
  );

  if (!ipLimit.allowed || !loginLimit.allowed) {
    await audit({
      action: "password.change",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: "rate_limited" },
    });
    throw Errors.tooMany();
  }

  // 先校验密码规则，再做 AD 配置与目录操作检查。
  const policyResult = validatePassword({
    password: input.newPassword,
    confirmPassword: input.confirmPassword,
    login: input.login,
    oldPassword: input.oldPassword,
    policy: config.password,
  });

  if (!policyResult.ok) {
    await audit({
      action: "password.change",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: policyResult.reason },
    });
    throw Errors.policyViolation(PASSWORD_POLICY_MESSAGE, policyResult.reason);
  }

  if (!isAdConfigured(config, secrets)) {
    throw Errors.configInvalid("AD 尚未配置，请联系管理员");
  }

  let user: AdUser | null = null;
  try {
    user = await withServiceClient(
      { ...config.ad, bindPassword: secrets.adBindPassword ?? "" },
      (client) => findUserByLogin(client, config.ad, input.login),
    );
  } catch (error) {
    if (error instanceof AdError && error.kind === "ambiguous") {
      throw Errors.badRequest(error.message);
    }
    throw mapAdToApiError(error);
  }

  if (!user) {
    await audit({
      action: "password.change",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: "user_not_found" },
    });
    throw Errors.invalidCredentials();
  }

  let oldPasswordVerified = false;
  try {
    await verifyUserPassword(config.ad, user.dn, input.oldPassword);
    oldPasswordVerified = true;
  } catch (error) {
    const adError = error instanceof AdError ? error : null;
    if (adError && adError.kind === "password-expired" && config.ad.allowExpiredPassword) {
      oldPasswordVerified = false;
    } else if (adError && adError.kind === "connection") {
      throw Errors.adUnavailable();
    } else {
      await audit({
        action: "password.change",
        result: "failure",
        login: input.login,
        ip: input.ip,
        userAgent: input.userAgent,
        detail: {
          reason: "old_password_invalid",
          adKind: adError?.kind,
          adCode: adError?.dataCode,
        },
      });
      throw Errors.invalidCredentials();
    }
  }

  try {
    if (config.ad.whoChangePassword === "user" && oldPasswordVerified) {
      await changePasswordAsUser(config.ad, user.dn, input.oldPassword, input.newPassword);
      if (config.ad.adForceUnlock) {
        try {
          await unlockAccountAsService(
            { ...config.ad, bindPassword: secrets.adBindPassword ?? "" },
            user.dn,
          );
        } catch (error) {
          await audit({
            action: "password.change",
            result: "success",
            login: input.login,
            ip: input.ip,
            userAgent: input.userAgent,
            detail: {
              reason: "unlock_failed",
              adKind: error instanceof AdError ? error.kind : undefined,
            },
          });
        }
      }
    } else {
      await resetPasswordAsService(
        { ...config.ad, bindPassword: secrets.adBindPassword ?? "" },
        user.dn,
        input.newPassword,
        { unlock: config.ad.adForceUnlock },
      );
    }
  } catch (error) {
    const adError = error instanceof AdError ? error : null;
    await audit({
      action: "password.change",
      result: "failure",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { reason: "ad_write_failed", adKind: adError?.kind, adCode: adError?.dataCode },
    });
    throw mapAdToApiError(error);
  }

  await audit({
    action: "password.change",
    result: "success",
    login: input.login,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  try {
    await sendPasswordChangedMail({
      config,
      secrets,
      login: input.login,
      mail: user.mail,
    });
  } catch (error) {
    await audit({
      action: "password.change",
      result: "success",
      login: input.login,
      ip: input.ip,
      userAgent: input.userAgent,
      detail: {
        mailError: error instanceof MailError ? error.diagnostic : String(error),
      },
    });
  }
}

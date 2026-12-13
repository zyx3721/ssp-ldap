import "server-only";

import zxcvbn from "zxcvbn";

import type { PasswordPolicy } from "@/server/config/schema";

/** 面向用户的统一密码规则提示；具体原因仅用于接口 reason 与审计。 */
export const PASSWORD_POLICY_MESSAGE = "密码不符合规则，请参考密码规则";

export type PasswordValidationInput = {
  password: string;
  confirmPassword: string;
  login: string;
  oldPassword?: string;
  policy: PasswordPolicy;
};

export type PasswordValidationResult =
  { ok: true } | { ok: false; reason: string; message: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/-/g, "\\-");
}

function countMatches(password: string, pattern: RegExp): number {
  return password.match(pattern)?.length ?? 0;
}

function countSpecial(password: string, policy: PasswordPolicy): number {
  if (policy.specialChars) {
    return countMatches(password, new RegExp(`[${escapeRegExp(policy.specialChars)}]`, "g"));
  }
  return countMatches(password, /[^A-Za-z0-9]/g);
}

function fail(reason: string, message: string): PasswordValidationResult {
  return { ok: false, reason, message };
}

export function validatePassword(input: PasswordValidationInput): PasswordValidationResult {
  const { password, confirmPassword, login, oldPassword, policy } = input;

  if (password !== confirmPassword) {
    return fail("nomatch", "两次输入的密码不一致");
  }

  const length = Array.from(password).length;
  if (policy.minLength > 0 && length < policy.minLength) {
    return fail("tooshort", `密码至少需要 ${policy.minLength} 位`);
  }
  if (policy.maxLength > 0 && length > policy.maxLength) {
    return fail("toobig", `密码最多允许 ${policy.maxLength} 位`);
  }

  const lower = countMatches(password, /[a-z]/g);
  const upper = countMatches(password, /[A-Z]/g);
  const digit = countMatches(password, /[0-9]/g);
  const special = countSpecial(password, policy);

  if (policy.minLower > 0 && lower < policy.minLower) {
    return fail("minlower", `至少需要 ${policy.minLower} 个小写字母`);
  }
  if (policy.minUpper > 0 && upper < policy.minUpper) {
    return fail("minupper", `至少需要 ${policy.minUpper} 个大写字母`);
  }
  if (policy.minDigit > 0 && digit < policy.minDigit) {
    return fail("mindigit", `至少需要 ${policy.minDigit} 个数字`);
  }
  if (policy.minSpecial > 0 && special < policy.minSpecial) {
    return fail("minspecial", `至少需要 ${policy.minSpecial} 个特殊字符`);
  }

  if (policy.forbiddenChars) {
    for (const char of policy.forbiddenChars) {
      if (password.includes(char)) {
        return fail("forbiddenchars", "密码包含被禁止的字符");
      }
    }
  }

  if (policy.diffLogin && password.toLowerCase() === login.toLowerCase()) {
    return fail("sameaslogin", "新密码不能与登录名相同");
  }

  if (policy.noReuse && oldPassword && password === oldPassword) {
    return fail("sameasold", "新密码不能与旧密码相同");
  }

  const lowerPassword = password.toLowerCase();
  for (const word of policy.forbiddenWords) {
    if (lowerPassword.includes(word.toLowerCase())) {
      return fail("forbiddenwords", "密码包含被禁止的词");
    }
  }

  if (policy.entropyCheck) {
    const score = zxcvbn(password).score;
    if (score < policy.minEntropy) {
      return fail("insufficiententropy", "密码强度不足，请使用更难猜测的组合");
    }
  }

  return { ok: true };
}

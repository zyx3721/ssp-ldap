import type { PasswordPolicy } from "@/server/config/schema";
import { formatCharList } from "@/lib/password-chars";

export type RequirementStatus = "pass" | "fail" | "pending";

export type PasswordRequirement = {
  id: string;
  label: string;
  status: RequirementStatus;
};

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

function status(hasPassword: boolean, passed: boolean): RequirementStatus {
  if (!hasPassword) return "pending";
  return passed ? "pass" : "fail";
}

export function evaluatePasswordRequirements(input: {
  password: string;
  login: string;
  oldPassword: string;
  policy: PasswordPolicy;
  strengthScore?: number;
  includeNoReuse?: boolean;
}): PasswordRequirement[] {
  const { password, login, oldPassword, policy, strengthScore, includeNoReuse = true } = input;
  const hasPassword = password.length > 0;
  const length = Array.from(password).length;
  const lower = countMatches(password, /[a-z]/g);
  const upper = countMatches(password, /[A-Z]/g);
  const digit = countMatches(password, /[0-9]/g);
  const special = countSpecial(password, policy);
  const requirements: PasswordRequirement[] = [];

  if (policy.minLength > 0 && policy.maxLength > 0) {
    requirements.push({
      id: "length",
      label:
        policy.minLength === policy.maxLength
          ? `必须为 ${policy.minLength} 位`
          : `至少 ${policy.minLength} 位，最多 ${policy.maxLength} 位`,
      status: status(hasPassword, length >= policy.minLength && length <= policy.maxLength),
    });
  } else if (policy.minLength > 0) {
    requirements.push({
      id: "minLength",
      label: `至少 ${policy.minLength} 位`,
      status: status(hasPassword, length >= policy.minLength),
    });
  } else if (policy.maxLength > 0) {
    requirements.push({
      id: "maxLength",
      label: `最多 ${policy.maxLength} 位`,
      status: status(hasPassword, length <= policy.maxLength),
    });
  }
  if (policy.minLower > 0) {
    requirements.push({
      id: "minLower",
      label: `至少 ${policy.minLower} 个小写字母`,
      status: status(hasPassword, lower >= policy.minLower),
    });
  }
  if (policy.minUpper > 0) {
    requirements.push({
      id: "minUpper",
      label: `至少 ${policy.minUpper} 个大写字母`,
      status: status(hasPassword, upper >= policy.minUpper),
    });
  }
  if (policy.minDigit > 0) {
    requirements.push({
      id: "minDigit",
      label: `至少 ${policy.minDigit} 个数字`,
      status: status(hasPassword, digit >= policy.minDigit),
    });
  }
  if (policy.minSpecial > 0) {
    requirements.push({
      id: "minSpecial",
      label: policy.specialChars
        ? `至少 ${policy.minSpecial} 个特殊字符（${formatCharList(policy.specialChars)}）`
        : `至少 ${policy.minSpecial} 个特殊字符`,
      status: status(hasPassword, special >= policy.minSpecial),
    });
  }
  if (policy.forbiddenChars) {
    const hasForbidden = Array.from(policy.forbiddenChars).some((char) => password.includes(char));
    requirements.push({
      id: "forbiddenChars",
      label: `不能包含禁止字符（${formatCharList(policy.forbiddenChars)}）`,
      status: status(hasPassword, !hasForbidden),
    });
  }
  if (policy.forbiddenWords.length > 0) {
    const lowerPassword = password.toLowerCase();
    const hasForbidden = policy.forbiddenWords.some((word) =>
      lowerPassword.includes(word.toLowerCase()),
    );
    requirements.push({
      id: "forbiddenWords",
      label: `不能包含禁止词（${policy.forbiddenWords.join("，")}）`,
      status: status(hasPassword, !hasForbidden),
    });
  }
  if (policy.diffLogin) {
    const different = !login || password.toLowerCase() !== login.toLowerCase();
    requirements.push({
      id: "diffLogin",
      label: "不能与登录名相同",
      status: !hasPassword ? "pending" : login ? (different ? "pass" : "fail") : "pending",
    });
  }
  if (policy.noReuse && includeNoReuse) {
    requirements.push({
      id: "noReuse",
      label: "不能与旧密码相同",
      status: !hasPassword || !oldPassword ? "pending" : password === oldPassword ? "fail" : "pass",
    });
  }
  if (policy.entropyCheck) {
    requirements.push({
      id: "entropy",
      label: `密码强度至少达到 ${policy.minEntropy} 级`,
      status:
        !hasPassword || strengthScore === undefined
          ? "pending"
          : strengthScore >= policy.minEntropy
            ? "pass"
            : "fail",
    });
  }

  return requirements;
}

export function strengthLabel(score?: number | null): string {
  switch (score) {
    case 0:
      return "很弱";
    case 1:
      return "弱";
    case 2:
      return "一般";
    case 3:
      return "强";
    case 4:
      return "很强";
    default:
      return "尚未输入";
  }
}

export function strengthBarColor(score?: number | null): string {
  switch (score) {
    case 0:
      return "bg-red-500";
    case 1:
      return "bg-orange-500";
    case 2:
      return "bg-amber-500";
    case 3:
      return "bg-emerald-500";
    case 4:
      return "bg-emerald-600";
    default:
      return "bg-slate-200";
  }
}

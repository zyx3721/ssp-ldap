import type { PasswordPolicy } from "@/server/config/schema";
import { formatCharList } from "@/lib/password-chars";

export function policyHints(policy: PasswordPolicy): string[] {
  const hints: string[] = [];
  if (policy.minLength > 0 && policy.maxLength > 0) {
    hints.push(
      policy.minLength === policy.maxLength
        ? `必须为 ${policy.minLength} 位`
        : `至少 ${policy.minLength} 位，最多 ${policy.maxLength} 位`,
    );
  } else if (policy.minLength > 0) {
    hints.push(`至少 ${policy.minLength} 位`);
  } else if (policy.maxLength > 0) {
    hints.push(`最多 ${policy.maxLength} 位`);
  }
  if (policy.minLower > 0) hints.push(`至少 ${policy.minLower} 个小写字母`);
  if (policy.minUpper > 0) hints.push(`至少 ${policy.minUpper} 个大写字母`);
  if (policy.minDigit > 0) hints.push(`至少 ${policy.minDigit} 个数字`);
  if (policy.minSpecial > 0) {
    hints.push(
      policy.specialChars
        ? `至少 ${policy.minSpecial} 个特殊字符（${formatCharList(policy.specialChars)}）`
        : `至少 ${policy.minSpecial} 个特殊字符`,
    );
  }
  if (policy.forbiddenChars) {
    hints.push(`不能包含禁止字符（${formatCharList(policy.forbiddenChars)}）`);
  }
  if (policy.forbiddenWords.length > 0) {
    hints.push(`不能包含禁止词（${policy.forbiddenWords.join("，")}）`);
  }
  if (policy.diffLogin) hints.push("不能与登录名相同");
  if (policy.noReuse) hints.push("不能与旧密码相同");
  if (policy.entropyCheck) hints.push(`密码强度至少达到 ${policy.minEntropy} 级`);
  return hints;
}

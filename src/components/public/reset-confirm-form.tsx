"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, Info, Lock, User } from "lucide-react";

import {
  PasswordFormRow,
  PasswordIconInput,
  PasswordInputField,
  PasswordRulesPanel,
  usePasswordStrength,
} from "@/components/public/password-form-parts";
import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { apiFetch, errorMessage } from "@/lib/api";
import { evaluatePasswordRequirements } from "@/lib/password-requirements";
import type { PasswordPolicy } from "@/server/config/schema";

type VisibilityState = {
  new: boolean;
  confirm: boolean;
};

export function ResetConfirmForm({
  token,
  login,
  policy,
}: {
  token: string;
  login: string;
  policy: PasswordPolicy;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState<VisibilityState>({ new: false, confirm: false });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const toast = useToast();

  const activeStrength = usePasswordStrength(newPassword);
  const strengthScore = activeStrength?.score;
  const requirements = useMemo(
    () =>
      evaluatePasswordRequirements({
        password: newPassword,
        login,
        oldPassword: "",
        policy,
        strengthScore,
        includeNoReuse: false,
      }),
    [newPassword, login, policy, strengthScore],
  );

  function toggleVisibility(key: keyof VisibilityState) {
    setVisible((current) => ({ ...current, [key]: !current[key] }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!newPassword) {
      toast.error("新密码不能为空");
      document.getElementById("newPassword")?.focus();
      return;
    }

    if (!confirmPassword) {
      toast.error("确认新密码不能为空");
      document.getElementById("confirmPassword")?.focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("两次输入的密码不一致");
      document.getElementById("confirmPassword")?.focus();
      return;
    }

    setLoading(true);

    try {
      await apiFetch<{ message: string }>("/api/password/reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token, newPassword, confirmPassword }),
      });
      setSuccess(true);
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="px-6 py-10 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="size-7" />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-slate-100">
          密码重置成功
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          请使用新密码登录。如启用了下次登录改密，系统会提示您再次修改。
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
        >
          返回首页
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-5 py-3.5 dark:border-amber-900/60 dark:bg-amber-950/40">
        <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span className="text-sm font-semibold text-amber-900 dark:text-amber-200">
          请输入您的新密码
        </span>
      </div>

      <div className="flex items-start gap-2 border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          您可以通过邮件中的链接重置您的密码。
          <Link
            href="/reset"
            className="font-medium text-amber-700 underline underline-offset-2 transition hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200"
          >
            点击这里
          </Link>
          获取新链接。
        </span>
      </div>

      <PasswordRulesPanel
        requirements={requirements}
        policy={policy}
        password={newPassword}
        score={strengthScore ?? null}
        warning={activeStrength?.warning}
      />

      <div className="px-5 py-6">
        <form noValidate onSubmit={handleSubmit}>
          <div className="space-y-4">
            <PasswordFormRow label="用户名" htmlFor="resetLogin">
              <PasswordIconInput
                id="resetLogin"
                name="login"
                icon={User}
                autoComplete="username"
                value={login}
                readOnly
                className="cursor-not-allowed bg-slate-50 text-slate-500 dark:bg-slate-900/60"
              />
            </PasswordFormRow>

            <PasswordFormRow label="新密码" htmlFor="newPassword">
              <PasswordInputField
                id="newPassword"
                name="newPassword"
                icon={Lock}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                visible={visible.new}
                onToggle={() => toggleVisibility("new")}
                required
                maxLength={1024}
                placeholder="请输入新密码"
              />
            </PasswordFormRow>

            <PasswordFormRow label="确认新密码" htmlFor="confirmPassword">
              <PasswordInputField
                id="confirmPassword"
                name="confirmPassword"
                icon={Lock}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                visible={visible.confirm}
                onToggle={() => toggleVisibility("confirm")}
                required
                maxLength={1024}
                placeholder="请再次输入新密码"
              />
            </PasswordFormRow>
          </div>

          <div className="mt-6 flex justify-end sm:pl-[110px]">
            <Button type="submit" className="w-full sm:w-26" loading={loading}>
              提交
              {!loading ? <ArrowRight className="size-4" /> : null}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

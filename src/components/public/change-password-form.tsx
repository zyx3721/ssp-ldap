"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Info, Lock, User } from "lucide-react";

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
  old: boolean;
  new: boolean;
  confirm: boolean;
};

export function ChangePasswordForm({
  policy,
  resetEnabled,
}: {
  policy: PasswordPolicy;
  resetEnabled: boolean;
}) {
  const [login, setLogin] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState<VisibilityState>({
    old: false,
    new: false,
    confirm: false,
  });
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const activeStrength = usePasswordStrength(newPassword);
  const strengthScore = activeStrength?.score;
  const requirements = useMemo(
    () =>
      evaluatePasswordRequirements({
        password: newPassword,
        login,
        oldPassword,
        policy,
        strengthScore,
      }),
    [newPassword, login, oldPassword, policy, strengthScore],
  );

  function toggleVisibility(key: keyof VisibilityState) {
    setVisible((current) => ({ ...current, [key]: !current[key] }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const requiredFields = [
      { id: "login", value: login.trim(), message: "用户名不能为空" },
      { id: "oldPassword", value: oldPassword, message: "旧密码不能为空" },
      { id: "newPassword", value: newPassword, message: "新密码不能为空" },
      { id: "confirmPassword", value: confirmPassword, message: "确认新密码不能为空" },
    ];

    for (const field of requiredFields) {
      if (!field.value) {
        toast.error(field.message);
        document.getElementById(field.id)?.focus();
        return;
      }
    }

    if (newPassword !== confirmPassword) {
      toast.error("两次输入的密码不一致");
      document.getElementById("confirmPassword")?.focus();
      return;
    }

    setLoading(true);

    try {
      await apiFetch<{ message: string }>("/api/password/change", {
        method: "POST",
        body: JSON.stringify({ login, oldPassword, newPassword, confirmPassword }),
      });
      toast.success("密码修改成功。如已开启通知，系统会向您的邮箱发送确认邮件。");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50 px-5 py-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
          修改您的密码
        </div>
        {resetEnabled ? (
          <Link
            href="/reset"
            className="text-xs font-medium text-emerald-700 transition hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
          >
            重置密码
          </Link>
        ) : null}
      </div>

      <div className="flex items-start gap-2 border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        输入您的旧密码并设置新密码。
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
            <PasswordFormRow label="用户名" htmlFor="login">
              <PasswordIconInput
                id="login"
                name="login"
                icon={User}
                autoComplete="username"
                value={login}
                onChange={(event) => setLogin(event.target.value)}
                required
                maxLength={256}
                placeholder="请输入 AD 域用户名"
              />
            </PasswordFormRow>

            <PasswordFormRow label="旧密码" htmlFor="oldPassword">
              <PasswordInputField
                id="oldPassword"
                name="oldPassword"
                icon={Lock}
                autoComplete="current-password"
                value={oldPassword}
                onChange={(event) => setOldPassword(event.target.value)}
                visible={visible.old}
                onToggle={() => toggleVisibility("old")}
                required
                maxLength={1024}
                placeholder="请输入旧密码"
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

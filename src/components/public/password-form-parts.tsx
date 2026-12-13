"use client";

import { Check, Eye, EyeOff, Minus, ShieldCheck, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from "react";

import { Input } from "@/components/ui";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import {
  strengthBarColor,
  strengthLabel,
  type PasswordRequirement,
  type RequirementStatus,
} from "@/lib/password-requirements";
import type { PasswordPolicy } from "@/server/config/schema";

type Strength = {
  password: string;
  score: number;
  warning: string;
};

/** 延迟计算密码强度，避免每次按键都同步执行 zxcvbn。 */
export function usePasswordStrength(password: string): Strength | null {
  const [strength, setStrength] = useState<Strength | null>(null);

  useEffect(() => {
    if (!password) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void import("zxcvbn")
        .then(({ default: zxcvbn }) => {
          if (cancelled) return;
          const result = zxcvbn(password);
          setStrength({
            password,
            score: result.score,
            warning: result.feedback.warning ?? "",
          });
        })
        .catch(() => {
          if (!cancelled) setStrength(null);
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [password]);

  return strength && strength.password === password ? strength : null;
}

export function PasswordRulesPanel({
  requirements,
  policy,
  password,
  score,
  warning,
}: {
  requirements: PasswordRequirement[];
  policy: PasswordPolicy;
  password: string;
  score: number | null;
  warning?: string;
}) {
  const filled = score === null ? 0 : score + 1;
  const label = password ? (score === null ? "评估中…" : strengthLabel(score)) : "尚未输入";
  const strengthTextColor =
    score === null
      ? "text-slate-400 dark:text-slate-500"
      : score <= 1
        ? "text-red-600 dark:text-red-400"
        : score === 2
          ? "text-amber-600 dark:text-amber-400"
          : "text-emerald-600 dark:text-emerald-400";

  return (
    <div className="border-b border-amber-100/70 bg-amber-50/40 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          您的密码必须符合以下规则
        </p>
      </div>

      {requirements.length > 0 ? (
        <ul className="mt-2.5 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {requirements.map((requirement) => (
            <li
              key={requirement.id}
              className={cn(
                "flex items-center gap-2 text-xs",
                requirement.status === "fail"
                  ? "text-red-600 dark:text-red-400"
                  : requirement.status === "pass"
                    ? "text-slate-600 dark:text-slate-300"
                    : "text-slate-400 dark:text-slate-500",
              )}
            >
              <RequirementMark status={requirement.status} />
              {requirement.label}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">当前未启用额外规则。</p>
      )}

      <div className="mt-4 rounded-xl border border-slate-200 bg-white/70 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-950/50">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
            <ShieldCheck className="size-3.5" />
            密码强度
          </span>
          <span aria-live="polite" className={cn("font-medium", strengthTextColor)}>
            {label}
          </span>
        </div>
        <div
          className="mt-2 flex gap-1"
          role="progressbar"
          aria-label="密码强度"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={score ?? 0}
        >
          {Array.from({ length: 5 }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                index < filled ? strengthBarColor(score) : "bg-slate-200 dark:bg-slate-700",
              )}
            />
          ))}
        </div>
        {policy.entropyCheck ? (
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-500">
            需要达到 {policy.minEntropy} 级及以上
          </p>
        ) : null}
        {warning ? (
          <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
            该密码包含常见模式，建议增加长度或随机性。
          </p>
        ) : null}
      </div>
    </div>
  );
}

function RequirementMark({ status }: { status: RequirementStatus }) {
  if (status === "pass") {
    return (
      <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
    );
  }
  if (status === "fail") {
    return <X className="size-3.5 shrink-0 text-red-500 dark:text-red-400" aria-hidden />;
  }
  return <Minus className="size-3.5 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />;
}

export function PasswordFormRow({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[110px_1fr] sm:items-start">
      <label
        htmlFor={htmlFor}
        className="text-sm font-medium text-slate-600 sm:pt-2.5 sm:text-right dark:text-slate-300"
      >
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PasswordIconInput({
  icon: Icon,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { icon: LucideIcon }) {
  return (
    <div className="relative w-full">
      <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
      <Input {...props} className={cn("pl-9", className)} />
    </div>
  );
}

export function PasswordInputField({
  icon: Icon,
  visible,
  onToggle,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  icon: LucideIcon;
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="relative w-full">
      <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("pl-9 pr-10", className)}
      />
      <Tooltip
        content={visible ? "隐藏密码" : "显示密码"}
        side="top"
        className="absolute right-2 top-1/2 -translate-y-1/2"
      >
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? "隐藏密码" : "显示密码"}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </Tooltip>
    </div>
  );
}

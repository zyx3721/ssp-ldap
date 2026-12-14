"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, KeyRound } from "lucide-react";

import { Button, Field } from "@/components/ui";
import { PasswordInput } from "@/components/ui/password-input";
import { useToast } from "@/components/ui/toast";
import { adminHref } from "@/lib/admin-path";
import { ApiClientError, apiFetch, errorMessage } from "@/lib/api";

function rateLimitMessage(seconds: number): string {
  return `尝试过于频繁，请于 ${Math.max(1, Math.ceil(seconds / 60))} 分钟后重试`;
}

export function AdminLoginForm({
  sessionExpired = false,
  contextPath,
}: {
  sessionExpired?: boolean;
  contextPath: string;
}) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [retryAfter, setRetryAfter] = useState<number | null>(null);
  const toast = useToast();
  const expiredToastShown = useRef(false);

  useEffect(() => {
    if (!sessionExpired || expiredToastShown.current) return;
    expiredToastShown.current = true;

    toast.error("登录会话已过期，请重新登录");
    window.history.replaceState(window.history.state, "", adminHref(contextPath, "/login"));
  }, [sessionExpired, toast, contextPath]);

  useEffect(() => {
    if (retryAfter === null || retryAfter <= 0) return;
    const timer = window.setTimeout(
      () => setRetryAfter((current) => (current === null ? null : Math.max(0, current - 1))),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [retryAfter]);

  const rateLimited = retryAfter !== null && retryAfter > 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (rateLimited) {
      toast.error(rateLimitMessage(retryAfter ?? 0));
      return;
    }
    if (!key.trim()) {
      toast.error("访问密钥不能为空");
      return;
    }

    setLoading(true);

    try {
      await apiFetch("/api/admin/session", {
        method: "POST",
        body: JSON.stringify({ key }),
      });
      router.push(contextPath);
      router.refresh();
    } catch (requestError) {
      if (
        requestError instanceof ApiClientError &&
        requestError.status === 429 &&
        requestError.retryAfterSeconds
      ) {
        setRetryAfter(requestError.retryAfterSeconds);
        toast.error(rateLimitMessage(requestError.retryAfterSeconds));
        return;
      }
      toast.error(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="space-y-4" method="post" noValidate onSubmit={handleSubmit}>
      <Field label="访问密钥" htmlFor="adminKey">
        <PasswordInput
          id="adminKey"
          name="adminKey"
          autoComplete="current-password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          required
          maxLength={1024}
          placeholder="请输入管理后台访问密钥"
        />
      </Field>

      <Button type="submit" className="w-full" loading={loading}>
        <KeyRound className="size-4" />
        进入管理后台
      </Button>

      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        <Link
          href="/"
          className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          <ArrowLeft className="size-3.5" />
          返回修改密码
        </Link>
      </p>
    </form>
  );
}

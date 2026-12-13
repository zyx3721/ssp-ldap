"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";

import { Button, Field, Input } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { apiFetch, errorMessage } from "@/lib/api";

export function ResetRequestForm({ mailAddressUseLdap }: { mailAddressUseLdap: boolean }) {
  const [login, setLogin] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!login.trim()) {
      toast.error("用户名不能为空");
      document.getElementById("login")?.focus();
      return;
    }

    if (!mailAddressUseLdap) {
      if (!email.trim()) {
        toast.error("邮箱地址不能为空");
        document.getElementById("email")?.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        toast.error("邮箱地址格式不正确");
        document.getElementById("email")?.focus();
        return;
      }
    }

    setLoading(true);

    try {
      const result = await apiFetch<{ message: string }>("/api/password/reset/request", {
        method: "POST",
        body: JSON.stringify({ login, ...(mailAddressUseLdap ? {} : { email }) }),
      });
      toast.success(result.message);
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="px-6 py-7">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            重置密码
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            会向账号绑定的邮箱发送一次性重置链接。
          </p>
        </div>
        <span className="grid size-11 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">
          <Mail className="size-5" />
        </span>
      </div>

      <form className="space-y-4" noValidate onSubmit={handleSubmit}>
        <Field label="用户名" htmlFor="login">
          <Input
            id="login"
            name="login"
            autoComplete="username"
            value={login}
            onChange={(event) => setLogin(event.target.value)}
            required
            maxLength={256}
            placeholder="请输入 AD 域用户名"
          />
        </Field>

        {!mailAddressUseLdap ? (
          <Field label="邮箱地址" htmlFor="email">
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={320}
              placeholder="请输入账号绑定的邮箱"
            />
          </Field>
        ) : null}

        <Button type="submit" className="w-full" loading={loading}>
          发送重置邮件
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
        <Link
          href="/"
          className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          <ArrowLeft className="size-3.5" />
          返回修改密码
        </Link>
      </p>
    </div>
  );
}

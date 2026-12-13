"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { LogoutButton } from "@/components/admin/logout-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Tooltip } from "@/components/ui/tooltip";

const PAGE_TITLES = [
  { href: "/admin/ad", title: "AD 目录" },
  { href: "/admin/mail", title: "邮件与找回密码" },
  { href: "/admin/password", title: "密码规则" },
  { href: "/admin/reset", title: "限流与审计" },
  { href: "/admin/branding", title: "站点信息" },
  { href: "/admin/audit", title: "审计日志" },
  { href: "/admin", title: "概览" },
];

export function AdminTopbar() {
  const pathname = usePathname();
  const pageTitle =
    PAGE_TITLES.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
      ?.title ?? "管理后台";

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85 lg:px-6">
      <h1 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
        {pageTitle}
      </h1>
      <div className="flex items-center gap-1.5">
        <ThemeToggle tone="foreground" />
        <Tooltip content="返回修改密码" side="bottom">
          <Link
            href="/"
            aria-label="返回修改密码"
            className="inline-flex size-9 items-center justify-center rounded-lg text-foreground transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <ArrowLeft className="size-4" />
          </Link>
        </Tooltip>
        <LogoutButton />
      </div>
    </header>
  );
}

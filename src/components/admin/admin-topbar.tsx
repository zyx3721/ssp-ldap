"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { LogoutButton } from "@/components/admin/logout-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Tooltip } from "@/components/ui/tooltip";
import { DEFAULT_ADMIN_CONTEXT_PATH, toAdminLogicalPath } from "@/lib/admin-path";

const PAGE_TITLES = [
  { path: "/ad", title: "AD 目录" },
  { path: "/mail", title: "邮件与找回密码" },
  { path: "/password", title: "密码规则" },
  { path: "/reset", title: "限流与审计" },
  { path: "/branding", title: "站点信息" },
  { path: "/audit", title: "审计日志" },
  { path: "", title: "概览" },
];

export function AdminTopbar({ contextPath }: { contextPath: string }) {
  const pathname = usePathname();
  const logicalPathname = toAdminLogicalPath(pathname, contextPath);
  const pageTitle =
    PAGE_TITLES.find((item) => {
      const logicalHref = `${DEFAULT_ADMIN_CONTEXT_PATH}${item.path}`;
      return (
        logicalPathname === logicalHref || logicalPathname.startsWith(`${logicalHref}/`)
      );
    })?.title ?? "管理后台";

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
        <LogoutButton contextPath={contextPath} />
      </div>
    </header>
  );
}

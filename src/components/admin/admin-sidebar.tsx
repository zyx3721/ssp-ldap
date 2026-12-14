"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  KeyRound,
  Mail,
  Palette,
  ScrollText,
  ServerCog,
  Settings2,
} from "lucide-react";
import { useState } from "react";

import { Tooltip } from "@/components/ui/tooltip";
import {
  DEFAULT_ADMIN_CONTEXT_PATH,
  adminHref,
  toAdminLogicalPath,
} from "@/lib/admin-path";
import { cn } from "@/lib/cn";

const NAV_ITEMS = [
  { path: "", label: "概览", icon: LayoutDashboard },
  { path: "/ad", label: "AD 目录", icon: ServerCog },
  { path: "/mail", label: "邮件与找回密码", icon: Mail },
  { path: "/password", label: "密码规则", icon: KeyRound },
  { path: "/reset", label: "限流与审计", icon: Settings2 },
  { path: "/branding", label: "站点信息", icon: Palette },
  { path: "/audit", label: "审计日志", icon: ScrollText },
];

export function AdminSidebar({ iconUrl, contextPath }: { iconUrl?: string; contextPath: string }) {
  const pathname = usePathname();
  const logicalPathname = toAdminLogicalPath(pathname, contextPath);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        "relative border-b border-slate-200 bg-white transition-[width] duration-200 md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:border-b-0 md:border-r dark:border-slate-800 dark:bg-slate-900",
        collapsed ? "md:w-[72px]" : "md:w-60",
      )}
    >
      <div
        className={cn(
          "flex h-14 items-center gap-2.5 border-b border-slate-200 px-5 dark:border-slate-800",
          collapsed && "md:justify-center md:gap-0 md:px-0",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={iconUrl || "/default-icon.svg"}
          alt="站点图标"
          className="size-9 rounded-xl object-contain"
        />
        <div className={cn("leading-tight", collapsed && "md:hidden")}>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">SSP LDAP</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">自助密码服务</p>
        </div>
      </div>

      <p
        className={cn(
          "px-5 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400",
          collapsed && "md:hidden",
        )}
      >
        管理后台
      </p>

      <nav
        className={cn(
          "flex gap-1 overflow-x-auto px-3 pb-3 md:min-h-0 md:flex-1 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:px-3 md:pb-6",
          collapsed && "md:pt-4",
        )}
      >
        {NAV_ITEMS.map((item) => {
          const logicalHref = `${DEFAULT_ADMIN_CONTEXT_PATH}${item.path}`;
          const active =
            item.path === ""
              ? logicalPathname === logicalHref
              : logicalPathname.startsWith(logicalHref);
          const Icon = item.icon;
          const link = (
            <Link
              key={logicalHref}
              href={adminHref(contextPath, item.path)}
              aria-label={item.label}
              className={cn(
                "inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition md:w-full",
                collapsed && "md:justify-center md:gap-0 md:px-0",
                active
                  ? "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100",
              )}
            >
              <Icon className="size-4.5 shrink-0" />
              <span className={cn(collapsed && "md:hidden")}>{item.label}</span>
            </Link>
          );

          return collapsed ? (
            <Tooltip key={logicalHref} content={item.label} side="right" className="md:w-full">
              {link}
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>

      <div className="absolute -right-3 top-1/2 z-20 hidden -translate-y-1/2 md:block">
        <Tooltip content={collapsed ? "展开侧边栏" : "收起侧边栏"} side="right">
          <button
            type="button"
            aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
            className="flex size-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {collapsed ? (
              <ChevronRight className="size-3.5" />
            ) : (
              <ChevronLeft className="size-3.5" />
            )}
          </button>
        </Tooltip>
      </div>
    </aside>
  );
}

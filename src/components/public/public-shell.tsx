import Link from "next/link";
import { Settings2 } from "lucide-react";

import { Card } from "@/components/ui";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { getAdminContextPath, getAdminEntryPublic } from "@/server/config/context-path";

export function PublicShell({
  appName,
  iconUrl,
  backgroundUrl,
  backgroundOpacity = 25,
  footerText,
  width = "md",
  children,
}: {
  appName: string;
  iconUrl?: string;
  backgroundUrl?: string;
  backgroundOpacity?: number;
  footerText?: string;
  width?: "md" | "wide";
  children: React.ReactNode;
}) {
  const mainWidth = width === "wide" ? "max-w-3xl public-main-wide" : "max-w-md";
  const layoutClass = width === "wide" ? "justify-start pt-2 pb-8" : "justify-center py-8";
  const adminContextPath = getAdminContextPath();
  const showAdminEntry = getAdminEntryPublic();

  return (
    <div className="relative flex min-h-screen flex-col">
      {backgroundUrl ? (
        <div
          className="pointer-events-none fixed inset-0 -z-20 bg-cover bg-center"
          style={{
            backgroundImage: `url("${backgroundUrl}")`,
            opacity: backgroundOpacity / 100,
          }}
          aria-hidden="true"
        />
      ) : null}

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-slate-900 dark:text-slate-100"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={iconUrl || "/default-icon.svg"}
            alt={appName}
            className="size-10 rounded-2xl object-contain"
          />
          <span className="text-base font-semibold tracking-tight">{appName}</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {showAdminEntry ? (
            <Link
              href={adminContextPath}
              className="inline-flex items-center gap-1.5 rounded-xl border border-transparent px-3 py-2 text-xs font-medium text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-700 hover:shadow-sm dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-200"
            >
              <Settings2 className="size-3.5" />
              管理入口
            </Link>
          ) : null}
        </div>
      </header>

      <main
        className={`relative mx-auto flex w-full ${mainWidth} flex-1 flex-col px-5 ${layoutClass}`}
      >
        <Card className="overflow-hidden card-enter">{children}</Card>

        <footer className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
          <p>{footerText || "请妥善保管您的密码，不要与他人共享。"}</p>
        </footer>
      </main>
    </div>
  );
}

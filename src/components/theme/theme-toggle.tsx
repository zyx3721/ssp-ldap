"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

import { cn } from "@/lib/cn";
import { Tooltip } from "@/components/ui/tooltip";

export function ThemeToggle({ tone = "muted" }: { tone?: "muted" | "foreground" }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.classList.contains("dark"));
    const timer = window.setTimeout(sync, 0);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  function toggleTheme() {
    const root = document.documentElement;
    const nextDark = root.classList.toggle("dark");
    setIsDark(nextDark);
    try {
      window.localStorage.setItem("theme", nextDark ? "dark" : "light");
    } catch {
      // 忽略隐私模式下的存储异常。
    }
  }

  const tooltipContent = isDark ? "切换到浅色模式" : "切换到深色模式";

  return (
    <Tooltip content={tooltipContent} side="bottom">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={tooltipContent}
        className={cn(
          "inline-flex size-9 items-center justify-center border border-transparent transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
          tone === "foreground"
            ? "rounded-lg text-foreground hover:bg-surface-muted"
            : "rounded-xl text-slate-500 hover:border-slate-300 hover:bg-white hover:text-slate-700 hover:shadow-sm dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-200",
        )}
      >
        <Moon className="size-4 dark:hidden" />
        <Sun className="hidden size-4 dark:block" />
      </button>
    </Tooltip>
  );
}

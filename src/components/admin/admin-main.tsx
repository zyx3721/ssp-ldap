"use client";

import { usePathname } from "next/navigation";

import { DEFAULT_ADMIN_CONTEXT_PATH, toAdminLogicalPath } from "@/lib/admin-path";
import { cn } from "@/lib/cn";

/** 审计日志列较多，单独放宽内容宽度；其他管理页保持原有阅读宽度。 */
export function AdminMain({
  children,
  contextPath,
}: {
  children: React.ReactNode;
  contextPath: string;
}) {
  const pathname = usePathname();
  const wide = toAdminLogicalPath(pathname, contextPath) === `${DEFAULT_ADMIN_CONTEXT_PATH}/audit`;

  return (
    <main
      className={cn(
        "mx-auto w-full px-4 py-4 lg:px-6 lg:py-6",
        wide ? "max-w-[100rem]" : "max-w-6xl",
      )}
    >
      {children}
    </main>
  );
}

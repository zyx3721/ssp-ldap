import type { Metadata } from "next";
import Script from "next/script";

import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { getAdminContextPath } from "@/server/config/context-path";
import { loadPublicConfig } from "@/server/services/public-config";

export async function generateMetadata(): Promise<Metadata> {
  const config = await loadPublicConfig();

  return {
    title: config.branding.appName || "SSP LDAP 自助密码服务",
    description: "修改密码与邮件重置密码",
    icons: {
      icon: config.branding.iconUrl || "/default-icon.svg",
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const adminContextPath = getAdminContextPath();

  return (
    <html lang="zh-CN" suppressHydrationWarning data-admin-context-path={adminContextPath}>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem("theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark");}catch(e){}})();`}
        </Script>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

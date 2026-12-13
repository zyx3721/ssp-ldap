"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

import { cn } from "@/lib/cn";
import { Input } from "@/components/ui";
import { Tooltip } from "@/components/ui/tooltip";

/** 带可见性切换的密码输入框，供后台 SMTP / AD 等服务账号密码复用。 */
export function PasswordInput({
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative w-full">
      <Input {...props} type={visible ? "text" : "password"} className={cn("pr-10", className)} />
      <Tooltip
        content={visible ? "隐藏密码" : "显示密码"}
        side="top"
        className="absolute right-2 top-1/2 -translate-y-1/2"
      >
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "隐藏密码" : "显示密码"}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </Tooltip>
    </div>
  );
}

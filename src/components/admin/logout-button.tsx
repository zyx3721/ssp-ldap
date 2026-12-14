"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { adminHref } from "@/lib/admin-path";
import { apiFetch, errorMessage } from "@/lib/api";

export function LogoutButton({ contextPath }: { contextPath: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  async function handleLogout() {
    setLoading(true);
    try {
      await apiFetch("/api/admin/session", { method: "DELETE" });
      router.push(adminHref(contextPath, "/login"));
      router.refresh();
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Tooltip content="退出管理后台" side="bottom">
      <Button
        variant="ghost"
        size="sm"
        className="size-9 px-0"
        aria-label="退出管理后台"
        loading={loading}
        onClick={handleLogout}
      >
        <LogOut className="size-4" />
      </Button>
    </Tooltip>
  );
}

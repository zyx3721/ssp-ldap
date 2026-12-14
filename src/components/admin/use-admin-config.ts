"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import type { Config, SectionName } from "@/server/config/schema";
import { adminHref, getClientAdminContextPath } from "@/lib/admin-path";
import { ApiClientError, apiFetch, errorMessage } from "@/lib/api";

export type AdminConfigResponse = {
  config: Config;
  secretStatus: {
    adBindPassword: boolean;
    smtpPassword: boolean;
  };
  versions: Record<SectionName, number>;
};

export type AdminSectionSaveResult = {
  version: number;
  cleanup?: {
    deleted: number;
    retentionDays: number;
  };
};

export async function saveAdminSection(
  section: string,
  payload: Record<string, unknown>,
  version: number,
): Promise<AdminSectionSaveResult> {
  return apiFetch<AdminSectionSaveResult>(`/api/admin/config/${section}`, {
    method: "PUT",
    body: JSON.stringify({ version, ...payload }),
  });
}

export function useAdminConfig() {
  const router = useRouter();
  const [data, setData] = useState<AdminConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<AdminConfigResponse>("/api/admin/config")
      .then((response) => {
        if (active) setData(response);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError instanceof ApiClientError && requestError.status === 401) {
          router.push(adminHref(getClientAdminContextPath(), "/login"));
          return;
        }
        setError(errorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  return { data, setData, loading, error, setError };
}

export type AuditRow = {
  id: number;
  at: string;
  action: string;
  result: "success" | "failure";
  login: string | null;
  ip: string | null;
  userAgent: string | null;
  detail: string | null;
};

export type AuditPageResponse = {
  total: number;
  page: number;
  pageSize: number;
  rows: AuditRow[];
};

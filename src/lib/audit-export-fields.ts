export const AUDIT_EXPORT_FIELDS = [
  { id: "time", label: "时间" },
  { id: "login", label: "登录名" },
  { id: "action", label: "动作" },
  { id: "result", label: "结果" },
  { id: "ip", label: "来源 IP" },
  { id: "userAgent", label: "User-Agent" },
  { id: "detail", label: "详情" },
] as const;

export type AuditExportFieldId = (typeof AUDIT_EXPORT_FIELDS)[number]["id"];

export const AUDIT_EXPORT_FORMATS = [
  { id: "xlsx", label: "XLSX" },
  { id: "xls", label: "XLS" },
  { id: "csv", label: "CSV" },
  { id: "txt", label: "TXT" },
] as const;

export type AuditExportFormat = (typeof AUDIT_EXPORT_FORMATS)[number]["id"];

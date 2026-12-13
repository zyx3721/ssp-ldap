export function prettyAuditDetail(value: string | null | undefined): string {
  if (!value) return "-";
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export function compactAuditDetail(value: string | null | undefined): string {
  const text = prettyAuditDetail(value);
  return text.replace(/\s+/g, " ").trim() || "-";
}

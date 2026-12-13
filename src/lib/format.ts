export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "-";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function isValidIpv4(value: string): boolean {
  const parts = value.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255)
  );
}

/** 归一化 IPv4-mapped IPv6、回环 IPv6，并去掉方括号与 zone id。 */
export function normalizeIpAddress(value: string): string {
  let ip = value.trim();
  if (ip.startsWith("[") && ip.includes("]")) {
    ip = ip.slice(1, ip.indexOf("]"));
  }
  ip = ip.split("%")[0]?.trim() ?? ip;

  if (ip === "::1" || ip === "0:0:0:0:0:0:0:1" || ip === "::ffff:7f00:1") {
    return "127.0.0.1";
  }

  const mapped = ip.match(/^(?:::ffff:|0:0:0:0:0:ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped && isValidIpv4(mapped[1])) return mapped[1];

  return ip;
}

/** 优先展示 IPv4；无 IPv4 时展示 IPv6；都没有返回 "-"。 */
export function formatIp(value: string | null | undefined): string {
  if (!value) return "-";

  const entries = value
    .split(",")
    .map((entry) => normalizeIpAddress(entry))
    .filter(Boolean);

  const ipv4 = entries.find((entry) => isValidIpv4(entry));
  if (ipv4) return ipv4;

  const ipv6 = entries.find((entry) => entry.includes(":"));
  return ipv6 ?? "-";
}

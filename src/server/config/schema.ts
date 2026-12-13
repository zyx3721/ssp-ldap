import { z } from "zod";

/** 保存 AD 配置时使用的地址校验；空值必须保留“LDAP 地址不能为空”提示。 */
export const adUrlSchema = z
  .string()
  .min(1, "LDAP 地址不能为空")
  .max(1024, "LDAP 地址过长")
  .refine((value) => /^ldaps?:\/\//i.test(value), "LDAP 地址必须以 ldap:// 或 ldaps:// 开头");

/** 存储层允许空字符串表示尚未配置，非空值仍需满足协议格式。 */
const adUrl = z
  .string()
  .max(1024, "LDAP 地址过长")
  .default("")
  .refine(
    (value) => value === "" || /^ldaps?:\/\//i.test(value),
    "LDAP 地址必须以 ldap:// 或 ldaps:// 开头",
  );

const emailLike = z
  .string()
  .min(1, "邮箱不能为空")
  .max(320, "邮箱过长")
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "邮箱格式不正确");

export const adSchema = z.object({
  url: adUrl,
  baseDN: z.string().max(1024).default(""),
  userFilter: z.string().max(2048).default(""),
  bindDN: z.string().max(1024).default(""),
  caCert: z.string().max(65536).nullable().default(null),
  rejectUnauthorized: z.boolean().default(true),
  startTLS: z.boolean().default(false),
  allowLegacyTLS: z.boolean().default(false),
  timeoutSeconds: z.number().int().min(3).max(60).default(8),
  whoChangePassword: z.enum(["user", "manager"]).default("manager"),
  adForceUnlock: z.boolean().default(true),
  mailAttributes: z.array(z.string().min(1)).min(1).default(["mail", "proxyAddresses"]),
  allowExpiredPassword: z.boolean().default(true),
});

export const smtpSchema = z.object({
  host: z.string().max(255).default(""),
  port: z.number().int().min(1).max(65535).default(465),
  secure: z.boolean().default(true),
  startTLS: z.boolean().default(false),
  rejectUnauthorized: z.boolean().default(true),
  authUser: z.string().max(320).default(""),
  fromEmail: emailLike.or(z.literal("")).default(""),
  fromName: z.string().max(200).default("自助密码服务"),
  publicBaseUrl: z
    .string()
    .max(512)
    .default("")
    .refine(
      (value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value),
      "公共地址必须是 http(s) URL",
    ),
  notifyOnChange: z.boolean().default(true),
  resetSubject: z.string().min(1).max(200).default("重置您的密码"),
  resetBody: z
    .string()
    .min(1)
    .max(10000)
    .default(
      "您好 {login}：\n\n请在 {expiresMinutes} 分钟内点击以下链接重置密码：\n{url}\n\n如非本人操作，请忽略本邮件。",
    ),
  changeSubject: z.string().min(1).max(200).default("您的密码已修改"),
  changeBody: z
    .string()
    .min(1)
    .max(10000)
    .default("您好 {login}：\n\n您的 {appName} 密码已修改。如非本人操作，请立即联系管理员。"),
  testRecipient: z.string().max(320).default(""),
});

/** 保存 SMTP 分区时的额外约束；读取旧配置仍使用 smtpSchema，避免历史数据无法加载。 */
export const smtpSaveSchema = smtpSchema.refine((value) => value.resetBody.includes("{url}"), {
  message: "重置邮件正文必须包含 {url} 占位符",
  path: ["resetBody"],
});

export const passwordSchema = z.object({
  minLength: z.number().int().min(0).max(256).default(8),
  maxLength: z.number().int().min(0).max(256).default(0),
  minLower: z.number().int().min(0).max(256).default(1),
  minUpper: z.number().int().min(0).max(256).default(1),
  minDigit: z.number().int().min(0).max(256).default(1),
  minSpecial: z.number().int().min(0).max(256).default(0),
  specialChars: z.string().max(256).default(""),
  forbiddenChars: z.string().max(256).default(""),
  forbiddenWords: z.array(z.string().min(1)).default([]),
  diffLogin: z.boolean().default(true),
  noReuse: z.boolean().default(true),
  entropyCheck: z.boolean().default(false),
  minEntropy: z.number().int().min(0).max(4).default(3),
});

export const resetSchema = z.object({
  enabled: z.boolean().default(true),
  mailAddressUseLdap: z.boolean().default(false),
  tokenTtlMinutes: z.number().int().min(10).max(180).default(30),
  obscureUserNotFound: z.boolean().default(true),
  forceChangeAfterReset: z.boolean().default(false),
});

export const securitySchema = z.object({
  changePerIp: z.number().int().min(1).max(100).default(10),
  changePerLogin: z.number().int().min(1).max(50).default(5),
  changeWindowMinutes: z.number().int().min(1).max(60).default(5),
  resetPerIp: z.number().int().min(1).max(100).default(5),
  resetPerLogin: z.number().int().min(1).max(50).default(3),
  resetWindowMinutes: z.number().int().min(1).max(60).default(10),
  adminLoginPerIp: z.number().int().min(1).max(50).default(5),
  adminLoginWindowMinutes: z.number().int().min(1).max(60).default(15),
  auditRetentionDays: z.number().int().min(1).max(365).default(90),
});

const brandingAssetUrl = z
  .string()
  .max(512)
  .default("")
  .refine(
    (value) =>
      value === "" ||
      /^\/api\/branding\/asset\/[0-9a-f]{32}\.(svg|png|ico|jpg|jpeg|webp)$/i.test(value) ||
      /^https?:\/\/[^\s"']+$/i.test(value),
    "资源地址不合法",
  );

export const brandingSchema = z.object({
  appName: z
    .string()
    .max(100)
    .default("SSP LDAP 自助密码服务")
    .refine((value) => value.trim().length > 0, "站点名称不能为空"),
  iconUrl: brandingAssetUrl,
  backgroundUrl: brandingAssetUrl,
  backgroundOpacity: z.number().int().min(0).max(100).default(25),
  footerText: z.string().max(500).default(""),
});

export const configSchema = z.object({
  ad: adSchema.default(adSchema.parse({})),
  smtp: smtpSchema.default(smtpSchema.parse({})),
  password: passwordSchema.default(passwordSchema.parse({})),
  reset: resetSchema.default(resetSchema.parse({})),
  security: securitySchema.default(securitySchema.parse({})),
  branding: brandingSchema.default(brandingSchema.parse({})),
});

export const sectionNames = ["ad", "smtp", "password", "reset", "security", "branding"] as const;

export type SectionName = (typeof sectionNames)[number];
export type Config = z.infer<typeof configSchema>;
export type AdConfig = z.infer<typeof adSchema>;
export type SmtpConfig = z.infer<typeof smtpSchema>;
export type PasswordPolicy = z.infer<typeof passwordSchema>;
export type ResetConfig = z.infer<typeof resetSchema>;
export type SecurityConfig = z.infer<typeof securitySchema>;
export type BrandingConfig = z.infer<typeof brandingSchema>;

export const sectionSchemas = {
  ad: adSchema,
  smtp: smtpSchema,
  password: passwordSchema,
  reset: resetSchema,
  security: securitySchema,
  branding: brandingSchema,
} satisfies Record<SectionName, z.ZodTypeAny>;

export function defaultConfig(): Config {
  return configSchema.parse({});
}

export function isSectionName(value: string): value is SectionName {
  return (sectionNames as readonly string[]).includes(value);
}

export function parseSection(section: SectionName, input: unknown) {
  return sectionSchemas[section].parse(input);
}

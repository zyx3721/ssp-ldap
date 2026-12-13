import "server-only";

import { z } from "zod";

import { decryptJson, encryptJson, randomToken } from "@/server/auth/crypto";

const resetTokenPayloadSchema = z.object({
  v: z.literal(1),
  login: z.string().min(1).max(256),
  exp: z.number().int().positive(),
  pwdLastSet: z.string().min(1).max(64),
  jti: z.string().min(1).max(128),
});

export type ResetTokenPayload = z.infer<typeof resetTokenPayloadSchema>;

export function createResetToken(input: {
  login: string;
  pwdLastSet: string;
  ttlMinutes: number;
}): string {
  const payload: ResetTokenPayload = {
    v: 1,
    login: input.login,
    exp: Math.floor(Date.now() / 1000) + input.ttlMinutes * 60,
    pwdLastSet: input.pwdLastSet,
    jti: randomToken(16),
  };
  return encryptJson(payload, "ssp-ldap/reset-token");
}

export function parseResetToken(token: string): ResetTokenPayload | null {
  try {
    const decoded = decryptJson<unknown>(token, "ssp-ldap/reset-token");
    const parsed = resetTokenPayloadSchema.safeParse(decoded);
    if (!parsed.success) return null;
    if (parsed.data.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function buildResetUrl(baseUrl: string, token: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  return `${normalized}/reset/confirm?token=${encodeURIComponent(token)}`;
}

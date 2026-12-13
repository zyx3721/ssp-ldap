import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import { getEnv } from "@/server/config/env";

export type KeyInfo = "ssp-ldap/config" | "ssp-ldap/reset-token" | "ssp-ldap/admin-jwt";

/** 从根密钥派生 32 字节子密钥，不同用途使用不同 info。 */
export function deriveKey(info: KeyInfo): Buffer {
  const key = Buffer.from(hkdfSync("sha256", getEnv().secretKey, "ssp-ldap/salt/v1", info, 32));
  return key;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** 等长比较前先做哈希，避免长度泄露；用于访问密钥与令牌摘要比较。 */
export function safeEqualString(a: string, b: string): boolean {
  const left = createHash("sha256").update(a, "utf8").digest();
  const right = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(left, right);
}

/** AES-256-GCM，格式：v1:<iv>:<tag>:<ciphertext>，全部 base64url。 */
export function encryptJson(value: unknown, info: KeyInfo): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(info), iv);
  cipher.setAAD(Buffer.from(info, "utf8"));
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decryptJson<T>(payload: string, info: KeyInfo): T {
  const [version, ivText, tagText, dataText] = payload.split(":");
  if (version !== "v1" || !ivText || !tagText || !dataText) {
    throw new Error("密文格式不正确");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    deriveKey(info),
    Buffer.from(ivText, "base64url"),
  );
  decipher.setAAD(Buffer.from(info, "utf8"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(dataText, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}

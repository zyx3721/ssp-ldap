import { describe, expect, it } from "vitest";

import { decryptJson, encryptJson, safeEqualString, sha256Hex } from "@/server/auth/crypto";

describe("crypto", () => {
  it("加密后可以解密", () => {
    const payload = { login: "alice", value: 42 };
    const encrypted = encryptJson(payload, "ssp-ldap/reset-token");
    expect(encrypted).not.toContain("alice");
    expect(decryptJson(encrypted, "ssp-ldap/reset-token")).toEqual(payload);
  });

  it("使用不同用途的密钥无法解密", () => {
    const encrypted = encryptJson({ secret: "x" }, "ssp-ldap/config");
    expect(() => decryptJson(encrypted, "ssp-ldap/reset-token")).toThrow();
  });

  it("密文被篡改时解密失败", () => {
    const encrypted = encryptJson({ secret: "x" }, "ssp-ldap/config");
    const tampered = `${encrypted.slice(0, -2)}AA`;
    expect(() => decryptJson(tampered, "ssp-ldap/config")).toThrow();
  });

  it("安全比较不同长度字符串", () => {
    expect(safeEqualString("abc", "abc")).toBe(true);
    expect(safeEqualString("abc", "abcd")).toBe(false);
    expect(sha256Hex("abc")).toHaveLength(64);
  });
});

import { describe, expect, it } from "vitest";

import { encodeAdPassword } from "@/server/ad/password";

describe("AD password encoding", () => {
  it("使用 UTF-16LE 并带双引号", () => {
    const encoded = encodeAdPassword("P@ssw0rd");
    expect(encoded.toString("utf16le")).toBe('"P@ssw0rd"');
  });

  it("保留 Unicode 字符", () => {
    const encoded = encodeAdPassword("密码Ab1");
    expect(encoded.toString("utf16le")).toBe('"密码Ab1"');
  });
});

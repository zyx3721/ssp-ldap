import { describe, expect, it } from "vitest";

import { defaultConfig } from "@/server/config/schema";
import { buildAdTlsOptions } from "@/server/ad/tls-options";

describe("AD TLS options", () => {
  const ad = defaultConfig().ad;

  it("默认不降低 TLS 版本", () => {
    const options = buildAdTlsOptions(ad, "dc.example.com");
    expect(options.servername).toBe("dc.example.com");
    expect(options.minVersion).toBeUndefined();
    expect(options.ciphers).toBeUndefined();
  });

  it("兼容旧版 TLS 时允许 TLSv1 并降低安全级别", () => {
    const options = buildAdTlsOptions(
      { ...ad, allowLegacyTLS: true, rejectUnauthorized: false },
      "dc.example.com",
    );
    expect(options.minVersion).toBe("TLSv1");
    expect(options.ciphers).toBe("DEFAULT@SECLEVEL=0");
    expect(options.rejectUnauthorized).toBe(false);
  });
});

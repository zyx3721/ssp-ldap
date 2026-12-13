import { describe, expect, it } from "vitest";

import { brandingAssetId } from "@/server/services/branding-assets";

describe("branding asset urls", () => {
  it("提取本地品牌资源 id", () => {
    expect(brandingAssetId("/api/branding/asset/0123456789abcdef0123456789abcdef.png")).toBe(
      "0123456789abcdef0123456789abcdef.png",
    );
  });

  it("忽略外部 URL 与非法路径", () => {
    expect(brandingAssetId("https://example.com/logo.png")).toBeNull();
    expect(brandingAssetId("/api/branding/asset/not-an-id.png")).toBeNull();
    expect(brandingAssetId(null)).toBeNull();
  });
});

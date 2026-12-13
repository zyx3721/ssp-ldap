import { describe, expect, it } from "vitest";

import { formatCharList, uniqueChars } from "@/lib/password-chars";

describe("password chars", () => {
  it("按字符去重并保留首次出现顺序", () => {
    expect(uniqueChars("!!!@#!")).toBe("!@#");
  });

  it("超长字符集合截断展示", () => {
    expect(formatCharList("abcdefghijklmn", 12)).toBe("abcdefghijkl…");
  });
});
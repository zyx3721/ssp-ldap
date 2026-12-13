import path from "node:path";

import { describe, expect, it } from "vitest";

import { resolveDatabaseLocation } from "@/server/config/database-path";

const cwd = path.resolve("virtual-ssp-ldap");

function fileUrl(file: string): string {
  return `file:${file.replace(/\\/g, "/")}`;
}

describe("database path", () => {
  it("默认使用 ./data/ssp.db", () => {
    const location = resolveDatabaseLocation({}, cwd);

    expect(location.dataDir).toBe(path.join(cwd, "data"));
    expect(location.databaseFile).toBe(path.join(cwd, "data", "ssp.db"));
    expect(location.databaseUrl).toBe(fileUrl(path.join(cwd, "data", "ssp.db")));
  });

  it("使用 SSP_DB_PATH 指定的相对文件", () => {
    const location = resolveDatabaseLocation({ SSP_DB_PATH: "./var/custom.db" }, cwd);

    expect(location.databaseFile).toBe(path.join(cwd, "var", "custom.db"));
    expect(location.dataDir).toBe(path.join(cwd, "var"));
    expect(location.databaseUrl).toBe(fileUrl(path.join(cwd, "var", "custom.db")));
  });

  it("使用 SSP_DB_PATH 指定的绝对文件", () => {
    const absolute = path.resolve(cwd, "absolute", "ssp.db");
    const location = resolveDatabaseLocation({ SSP_DB_PATH: absolute }, cwd);

    expect(location.databaseFile).toBe(absolute);
    expect(location.dataDir).toBe(path.dirname(absolute));
  });
});

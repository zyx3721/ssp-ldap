import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDir = path.join(os.tmpdir(), "ssp-ldap-test-db");
const databaseFile = path.join(dataDir, "ssp.db").replace(/\\/g, "/");

export default function setup() {
  mkdirSync(dataDir, { recursive: true });
  execFileSync(
    process.execPath,
    [path.join(process.cwd(), "scripts", "with-db.mjs"), "prisma", "db", "push", "--skip-generate"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        SSP_DB_PATH: databaseFile,
      },
      stdio: "inherit",
    },
  );

  return () => {
    rmSync(dataDir, { recursive: true, force: true });
  };
}

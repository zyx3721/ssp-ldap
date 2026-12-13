import { constants } from "node:fs";
import { access, mkdir } from "node:fs/promises";
import { NextResponse } from "next/server";

import { resolveDatabaseLocation } from "@/server/config/database-path";

export const runtime = "nodejs";

export async function GET() {
  const { dataDir } = resolveDatabaseLocation();
  try {
    await mkdir(dataDir, { recursive: true, mode: 0o700 });
    await access(dataDir, constants.W_OK);
    return NextResponse.json({ status: "ok", dataDirWritable: true });
  } catch {
    return NextResponse.json({ status: "error", dataDirWritable: false }, { status: 503 });
  }
}

import path from "node:path";

export type DatabaseLocation = {
  /** SQLite 文件所在目录，用于健康检查与目录权限。 */
  dataDir: string;
  /** SQLite 文件的绝对路径。 */
  databaseFile: string;
  /** 传给 Prisma / SQLite 的连接串。 */
  databaseUrl: string;
};

type EnvLike = Record<string, string | undefined>;

/**
 * 解析 SQLite 位置：只读取 SSP_DB_PATH，未设置时使用 ./data/ssp.db。
 * DATABASE_URL 仅由服务端根据该结果派生，不接受外部覆盖。
 */
export function resolveDatabaseLocation(
  env: EnvLike = process.env,
  cwd: string = process.cwd(),
): DatabaseLocation {
  const configured = env.SSP_DB_PATH?.trim();
  const databaseFile = configured
    ? path.resolve(cwd, configured)
    : path.join(cwd, "data", "ssp.db");

  return {
    dataDir: path.dirname(databaseFile),
    databaseFile,
    databaseUrl: `file:${databaseFile.replace(/\\/g, "/")}`,
  };
}

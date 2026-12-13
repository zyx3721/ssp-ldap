import "server-only";

import { prisma } from "@/server/db/client";

const BRANDING_ASSET_URL =
  /^\/api\/branding\/asset\/([0-9a-f]{32}\.(?:svg|png|ico|jpg|jpeg|webp))$/i;

export function brandingAssetId(url: string | null | undefined): string | null {
  if (!url) return null;
  return BRANDING_ASSET_URL.exec(url.trim())?.[1] ?? null;
}

/** 删除不再被品牌配置引用的本地资源；外部 URL 会被忽略。 */
export async function deleteBrandingAssets(
  urls: Array<string | null | undefined>,
): Promise<number> {
  const ids = [
    ...new Set(urls.map((url) => brandingAssetId(url)).filter((id): id is string => Boolean(id))),
  ];
  if (ids.length === 0) return 0;

  const result = await prisma.brandingAsset.deleteMany({
    where: { id: { in: ids } },
  });
  return result.count;
}

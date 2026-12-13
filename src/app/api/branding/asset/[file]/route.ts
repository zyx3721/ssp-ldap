import { prisma } from "@/server/db/client";

export const runtime = "nodejs";

const FILE_NAME_PATTERN = /^[0-9a-f]{32}\.(svg|png|ico|jpg|jpeg|webp)$/i;

export async function GET(_request: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params;
  if (!FILE_NAME_PATTERN.test(file)) {
    return new Response("Not found", { status: 404 });
  }

  const asset = await prisma.brandingAsset.findUnique({
    where: { id: file },
    select: { mime: true, data: true },
  });

  if (!asset) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.mime || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}

import "server-only";

import { ApiError, Errors } from "@/server/http/errors";

const DEFAULT_MAX_BYTES = 64 * 1024;

export async function readJson(request: Request, maxBytes = DEFAULT_MAX_BYTES): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw Errors.badRequest("请求格式必须是 application/json");
  }

  const declaredLength = Number.parseInt(request.headers.get("content-length") ?? "0", 10);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "请求体过大");
  }

  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "请求体过大");
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw Errors.badRequest("请求体不是合法 JSON");
  }
}

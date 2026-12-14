import { NextResponse, type NextRequest } from "next/server";

import { DEFAULT_ADMIN_CONTEXT_PATH } from "@/lib/admin-path";
import { getAdminContextPath } from "@/server/config/context-path";

export function proxy(request: NextRequest) {
  const contextPath = getAdminContextPath();
  if (contextPath === DEFAULT_ADMIN_CONTEXT_PATH) return NextResponse.next();

  const { pathname } = request.nextUrl;

  if (pathname === contextPath || pathname.startsWith(`${contextPath}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = `${DEFAULT_ADMIN_CONTEXT_PATH}${pathname.slice(contextPath.length)}`;
    return NextResponse.rewrite(url);
  }

  // 自定义路径生效后隐藏默认的 /admin，避免管理后台同时存在两个入口。
  if (
    pathname === DEFAULT_ADMIN_CONTEXT_PATH ||
    pathname.startsWith(`${DEFAULT_ADMIN_CONTEXT_PATH}/`)
  ) {
    return new NextResponse("Not Found", { status: 404 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon.ico).*)"],
};

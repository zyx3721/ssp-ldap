import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 产出 .next/standalone，运行镜像无需安装依赖。
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // 隐藏左下角的 Next.js 开发指示器（仅影响开发模式）。
  devIndicators: false,
  // Prisma 引擎会触发整项目文件追踪；显式排除运行时数据与部署脚本，
  // 避免 data/ 中的配置密文、SQLite 文件被打进 standalone 产物。
  outputFileTracingExcludes: {
    "/*": ["./data/**/*", "./deploy/**/*", "./scripts/**/*", "./.git/**/*"],
    "next-server": ["./data/**/*", "./deploy/**/*", "./scripts/**/*", "./.git/**/*"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

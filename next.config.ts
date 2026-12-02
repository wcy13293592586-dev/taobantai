import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  basePath: "/taobantai",
  assetPrefix: "/taobantai",
  env: {
    NEXT_PUBLIC_BASE_PATH: "/taobantai",
  },
};

export default nextConfig;

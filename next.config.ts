import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Middleware nay đi qua cả /api: giữ nguyên tệp Excel lớn khi import (mặc định cắt ở 10MB)
  experimental: { proxyClientMaxBodySize: "50mb" },
};

export default nextConfig;

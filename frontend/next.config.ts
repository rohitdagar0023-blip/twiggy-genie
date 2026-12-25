import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1440],
    imageSizes: [64, 96, 128, 256, 384],
    minimumCacheTTL: 2592000,
    qualities: [75, 80, 82],
  },
};

export default nextConfig;

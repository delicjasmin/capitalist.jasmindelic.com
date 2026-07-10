import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@repo/auth",
    "@repo/database",
    "@repo/engine",
    "@repo/game-server",
    "@repo/redis",
    "@repo/shared",
    "@repo/trpc",
  ],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
};

export default nextConfig;

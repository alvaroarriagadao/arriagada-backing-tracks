import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ithtjzmtcyrmyvhzpytr.supabase.co',
      },
    ],
  },
};

export default nextConfig;

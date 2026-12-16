import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@job-portal/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

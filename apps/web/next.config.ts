import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@kovagg/core', '@kovagg/db'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

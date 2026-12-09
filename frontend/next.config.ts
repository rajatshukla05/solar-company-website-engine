import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@solar/core'],
  poweredByHeader: false,
  experimental: { cpus: 2 },
};

export default config;

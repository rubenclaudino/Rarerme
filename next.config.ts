import type { NextConfig } from 'next';

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The local database is a development-only package that must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  // The address of the first test links.
  redirects: async () => [{ source: '/enter', destination: '/', permanent: false }],
  async headers() {
    return [
      { source: '/sounds/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};
export default config;

/** @type {import('next').NextConfig} */
const backend = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  async rewrites() {
    // In development the frontend proxies /api and /health to the backend so
    // cookies are same-origin and CORS is never needed. In production the
    // nginx container does the same.
    return [
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
      { source: '/health/:path*', destination: `${backend}/health/:path*` },
    ];
  },
};

export default nextConfig;
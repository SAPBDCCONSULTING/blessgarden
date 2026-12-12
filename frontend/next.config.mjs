/** @type {import('next').NextConfig} */
const backend = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  async rewrites() {
    // On Vercel, top-level service rewrites in vercel.json send /api and
    // /health to the Nest backend. Skip Next's proxy there so requests are
    // not double-routed. Locally (next dev / Docker), keep same-origin
    // proxying so the browser can use credentials: include without CORS.
    if (process.env.VERCEL) {
      return [];
    }
    return [
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
      { source: '/health/:path*', destination: `${backend}/health/:path*` },
    ];
  },
};

export default nextConfig;
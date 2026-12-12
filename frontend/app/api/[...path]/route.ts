import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Proxies /api/* to the Nest backend when Vercel service rewrites are not
 * applied (e.g. project Root Directory is `frontend`). Prefers BACKEND_URL
 * from a service binding; falls back to a clear JSON 503 instead of letting
 * the App Router catch-all return HTML (which crashed auth).
 */
async function proxy(req: NextRequest, path: string[]) {
  const base = (process.env.BACKEND_URL || '').replace(/\/$/, '');
  if (!base) {
    return NextResponse.json(
      {
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message:
            'API backend is unavailable. Set the Vercel project Root Directory to the repo root so services routing works, or set BACKEND_URL.',
        },
      },
      { status: 503 },
    );
  }

  const target = new URL(`/api/${path.map(encodeURIComponent).join('/')}`, `${base}/`);
  target.search = req.nextUrl.search;

  const headers = new Headers();
  const cookie = req.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const accept = req.headers.get('accept');
  if (accept) headers.set('accept', accept);
  // Browser→Next is already same-origin. Do not forward Origin to Nest: the
  // upstream Host is the internal service URL, so Origin≠Host trips CSRF.
  const publicHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (publicHost) headers.set('x-forwarded-host', publicHost);
  headers.set('x-forwarded-proto', req.headers.get('x-forwarded-proto') || 'https');

  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: 'manual',
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await req.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch {
    return NextResponse.json(
      { error: { code: 'BAD_GATEWAY', message: 'Failed to reach API backend.' } },
      { status: 502 },
    );
  }

  const outHeaders = new Headers();
  const upstreamType = upstream.headers.get('content-type');
  if (upstreamType) outHeaders.set('content-type', upstreamType);
  const setCookie = upstream.headers.getSetCookie?.() ?? [];
  for (const c of setCookie) outHeaders.append('set-cookie', c);
  if (setCookie.length === 0) {
    const single = upstream.headers.get('set-cookie');
    if (single) outHeaders.set('set-cookie', single);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

type Ctx = { params: { path: string[] } };

export async function GET(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}
export async function POST(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}
export async function PATCH(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}
export async function OPTIONS(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}

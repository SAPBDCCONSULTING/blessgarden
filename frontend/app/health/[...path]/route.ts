import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function proxy(req: NextRequest, path: string[]) {
  const base = (process.env.BACKEND_URL || '').replace(/\/$/, '');
  if (!base) {
    return NextResponse.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'API backend is unavailable.' } },
      { status: 503 },
    );
  }

  const target = new URL(`/health/${path.map(encodeURIComponent).join('/')}`, `${base}/`);
  target.search = req.nextUrl.search;

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: { accept: req.headers.get('accept') ?? 'application/json' },
      redirect: 'manual',
    });
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
      },
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'BAD_GATEWAY', message: 'Failed to reach API backend.' } },
      { status: 502 },
    );
  }
}

type Ctx = { params: { path: string[] } };

export async function GET(req: NextRequest, ctx: Ctx) {
  return proxy(req, ctx.params.path);
}

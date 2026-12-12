/**
 * Origins allowed for CORS and CSRF origin checks.
 * Includes configured env values plus the current Vercel deployment URLs
 * so preview/production hosts work without editing CORS_ORIGIN on every deploy.
 */
export function configuredOrigins(corsOrigin: string, appUrl: string, apiUrl: string): string[] {
  return [
    ...corsOrigin.split(','),
    appUrl,
    apiUrl,
    ...vercelDeploymentOrigins(),
  ]
    .map((o) => o.trim())
    .filter(Boolean);
}

export function vercelDeploymentOrigins(): string[] {
  const hosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter((h): h is string => Boolean(h?.trim()));

  return hosts.flatMap((host) => {
    const h = host.replace(/^https?:\/\//, '');
    return [`https://${h}`, `http://${h}`];
  });
}

/** True when the browser Origin matches this request's Host (same deployment). */
export function isSameDeploymentOrigin(origin: string, hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  try {
    const originHost = new URL(origin).host;
    const requestHost = hostHeader.trim().toLowerCase();
    return originHost.toLowerCase() === requestHost;
  } catch {
    return false;
  }
}

/** On Vercel, allow any *.vercel.app Origin (previews + production aliases). */
export function isVercelAppOrigin(origin: string): boolean {
  if (!process.env.VERCEL) return false;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === 'vercel.app' || host.endsWith('.vercel.app');
  } catch {
    return false;
  }
}

export function isAllowedOrigin(
  origin: string | undefined,
  allowed: Iterable<string>,
  hostHeader?: string,
): boolean {
  if (!origin) return true;
  const set = allowed instanceof Set ? allowed : new Set(allowed);
  if (set.has(origin)) return true;
  if (isSameDeploymentOrigin(origin, hostHeader)) return true;
  return isVercelAppOrigin(origin);
}

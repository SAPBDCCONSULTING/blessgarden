import { configuredOrigins, isAllowedOrigin, isSameDeploymentOrigin } from './allowed-origins';

describe('allowed-origins', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('includes configured and Vercel deployment origins', () => {
    process.env.VERCEL_URL = 'blessgarden-abc.vercel.app';
    process.env.VERCEL_BRANCH_URL = 'blessgarden-git-main.vercel.app';
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;

    const origins = configuredOrigins(
      'http://localhost:8080',
      'http://localhost:8080',
      'http://localhost:4000',
    );

    expect(origins).toEqual(
      expect.arrayContaining([
        'http://localhost:8080',
        'http://localhost:4000',
        'https://blessgarden-abc.vercel.app',
        'https://blessgarden-git-main.vercel.app',
      ]),
    );
  });

  it('allows same-deployment Origin vs Host', () => {
    expect(isSameDeploymentOrigin('https://app.vercel.app', 'app.vercel.app')).toBe(true);
    expect(isSameDeploymentOrigin('https://evil.example', 'app.vercel.app')).toBe(false);
  });

  it('allows missing Origin and configured Origin', () => {
    const allowed = new Set(['https://app.example']);
    expect(isAllowedOrigin(undefined, allowed)).toBe(true);
    expect(isAllowedOrigin('https://app.example', allowed)).toBe(true);
    expect(isAllowedOrigin('https://other.example', allowed, 'app.example')).toBe(false);
    expect(isAllowedOrigin('https://preview.vercel.app', allowed, 'preview.vercel.app')).toBe(true);
  });

  it('allows *.vercel.app Origins when running on Vercel', () => {
    const allowed = new Set(['http://localhost:8080']);
    process.env.VERCEL = '1';
    expect(isAllowedOrigin('https://bless-garden.vercel.app', allowed, 'backend.internal')).toBe(true);
    expect(isAllowedOrigin('https://evil.example', allowed, 'backend.internal')).toBe(false);
    delete process.env.VERCEL;
    expect(isAllowedOrigin('https://bless-garden.vercel.app', allowed, 'backend.internal')).toBe(false);
  });
});

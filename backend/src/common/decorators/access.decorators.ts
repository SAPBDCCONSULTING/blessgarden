import { SetMetadata } from '@nestjs/common';

/** Route metadata keys for the auth/permission guards. */
export const IS_PUBLIC_KEY = 'isPublic';
export const PERMISSIONS_KEY = 'permissions';

/** Marks a route as reachable without a session (health, login, registration). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Requires every listed permission key. */
export const RequirePermissions = (...keys: string[]) =>
  SetMetadata(PERMISSIONS_KEY, { all: keys });

/** Requires at least one of the listed permission keys. */
export const RequireAnyPermission = (...keys: string[]) =>
  SetMetadata(PERMISSIONS_KEY, { any: keys });

/** Dev-only annotation used by quick-login handlers (refused in production). */
export const DEV_ONLY_KEY = 'devOnly';
export const DevOnly = () => SetMetadata(DEV_ONLY_KEY, true);

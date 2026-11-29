import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../http-errors';
import { IS_PUBLIC_KEY } from '../decorators/access.decorators';
import { SESSION_COOKIE, UserContext } from '../user-context';
import { SessionLoader } from './session-loader';

/**
 * Session authentication guard (BRD 4.2): the secure httpOnly cookie is
 * resolved against a database session on every request.
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private loader: SessionLoader,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest<Request & { user?: UserContext; sessionId?: string }>();
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];

    const loaded = await this.loader.load(token);
    if (!loaded) {
      if (isPublic) {
        req.user = undefined as unknown as UserContext;
        return true;
      }
      throw new UnauthorizedException('Please sign in to continue.');
    }
    req.user = loaded.user;
    req.sessionId = loaded.session.id;
    return true;
  }
}

/**
 * Permission guard (BRD 3.4): every permission is checked at the API level.
 * Keys come from the database role mapping, so Super Admin can remap roles
 * without code changes.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const meta = this.reflector.getAllAndOverride<{ all?: string[]; any?: string[] }>(
      'permissions',
      [context.getHandler(), context.getClass()],
    );
    if (!meta) return true;
    const req = context.switchToHttp().getRequest<Request & { user?: UserContext }>();
    const user = req.user;
    if (!user) return false;
    const has = (key: string) => user.permissionKeys.has(key);
    if (meta.all) {
      const ok = meta.all.every(has);
      if (!ok) throw ApiError.forbidden();
      return true;
    }
    if (meta.any) {
      const ok = meta.any.some(has);
      if (!ok) throw ApiError.forbidden();
      return true;
    }
    return true;
  }
}

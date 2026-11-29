import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserContext } from '../user-context';

/** Returns the authenticated user context attached by the session guard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UserContext => {
    const req = ctx.switchToHttp().getRequest();
    return req.user as UserContext;
  },
);

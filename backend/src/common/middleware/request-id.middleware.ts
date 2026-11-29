import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { newRequestId } from '../utils/id';

/** Attaches an X-Request-Id to every request for structured log correlation. */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const incoming = req.header('x-request-id');
    const id = incoming && incoming.length <= 64 ? incoming : newRequestId();
    res.setHeader('X-Request-Id', id);
    (req as Request & { requestId: string }).requestId = id;
    next();
  }
}

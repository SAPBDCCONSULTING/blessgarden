import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';

/**
 * Wraps every successful response as { data: ... } (BRD 22). Controllers
 * that need list metadata return { wrapped: true, data, meta } which passes
 * through untouched.
 */
@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data) => {
        if (
          data &&
          typeof data === 'object' &&
          !Array.isArray(data) &&
          (data as { wrapped?: boolean }).wrapped === true
        ) {
          const { wrapped, ...rest } = data as Record<string, unknown> & { wrapped: boolean };
          void wrapped;
          return rest;
        }
        return { data };
      }),
    );
  }
}

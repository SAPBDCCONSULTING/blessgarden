import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/decorators/access.decorators';

@Controller()
export class RootController {
  /** Basic API identity, useful for smoke tests. */
  @Public()
  @Get()
  info() {
    return {
      name: 'BlockCircle API',
      version: 'v1',
      docs: '/api/v1/docs',
    };
  }
}

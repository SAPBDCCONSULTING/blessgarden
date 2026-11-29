import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserContext } from '../../common/user-context';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(private service: SearchService) {}

  @Get()
  search(@CurrentUser() user: UserContext, @Query('q') q?: string) {
    return this.service.search(user, q ?? '');
  }
}
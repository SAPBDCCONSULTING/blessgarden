import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { BoardService } from './board.service';

export class ModerationDto {
  @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

/** Board administration + moderation (BRD 10.5). */
@Controller('admin')
export class BoardAdminController {
  constructor(private board: BoardService) {}

  @RequirePermissions('moderation.act')
  @Get('listings')
  list(@Query('status') status?: string) {
    return this.board.adminList(status);
  }

  @RequirePermissions('moderation.act')
  @Post('listings/:id/hide')
  hide(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ModerationDto) {
    return this.board.hide(admin, id, dto.reason);
  }

  @RequirePermissions('moderation.act')
  @Post('listings/:id/remove')
  remove(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ModerationDto) {
    return this.board.remove(admin, id, dto.reason);
  }

  @RequirePermissions('moderation.act')
  @Post('listings/:id/restore')
  restore(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.board.restore(admin, id);
  }
}
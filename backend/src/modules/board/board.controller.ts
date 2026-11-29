import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { BoardService } from './board.service';

export class CreateListingDto {
  @IsIn(['BUY', 'SELL', 'GIVE_AWAY', 'BORROW', 'LEND', 'LOOKING_FOR', 'HELP_NEEDED', 'HELP_OFFERED', 'SERVICE_RECOMMENDATION'])
  type: string;

  @IsString() @MinLength(3) @MaxLength(120) title: string;
  @IsString() @MinLength(3) @MaxLength(4000) description: string;
  @IsOptional() @IsInt() price?: number;
  @IsOptional() @IsString() categoryKey?: string;
  @IsIn(['EVERYONE', 'APPROVED_RESPONDERS', 'HIDDEN']) contactSharing: 'EVERYONE' | 'APPROVED_RESPONDERS' | 'HIDDEN';
  @IsOptional() @IsString({ each: true }) fileIds?: string[];
}

export class RespondDto {
  @IsString() @MinLength(1) @MaxLength(2000) body: string;
}

export class ModerationDto {
  @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

/** Neighbourhood board endpoints (BRD 10). */
@Controller()
export class BoardController {
  constructor(private board: BoardService) {}

  @Get('listings')
  list(@Query('type') type?: string, @Query('q') q?: string) {
    return this.board.list({ type, q });
  }

  @Get('listings/mine')
  mine(@CurrentUser() user: UserContext) {
    return this.board.myListings(user);
  }

  @Get('listings/saved')
  saved(@CurrentUser() user: UserContext) {
    return this.board.savedListings(user);
  }

  @Get('listings/:id')
  get(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.board.get(user, id);
  }

  @Post('listings')
  create(@CurrentUser() user: UserContext, @Body() dto: CreateListingDto) {
    return this.board.create(user, dto);
  }

  @Put('listings/:id')
  update(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: Partial<CreateListingDto>) {
    return this.board.update(user, id, dto);
  }

  @Post('listings/:id/complete')
  complete(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.board.complete(user, id);
  }

  @Post('listings/:id/save')
  save(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.board.toggleSave(user, id);
  }

  @Post('listings/:id/respond')
  respond(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: RespondDto) {
    return this.board.respond(user, id, dto.body);
  }

  @Post('listings/:id/approve-contact/:responseId')
  approveContact(@CurrentUser() user: UserContext, @Param('id') id: string, @Param('responseId') responseId: string) {
    return this.board.approveContact(user, id, responseId);
  }
}
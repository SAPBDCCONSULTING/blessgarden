import { Body, Controller, Get, Param, Query, Post, Put } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserContext } from '../../common/user-context';
import { AnnouncementsService } from './announcements.service';

/** Resident announcements view (BRD 7.2). */
@Controller('announcements')
export class AnnouncementsController {
  constructor(private service: AnnouncementsService) {}

  @Get()
  list(@CurrentUser() user: UserContext, @Query('category') category?: string) {
    return this.service.listFor(user, { categoryKey: category });
  }

  @Get(':id')
  get(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.service.getFor(user, id);
  }

  @Post(':id/read')
  markRead(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.service.markRead(user, id);
  }

  @Post(':id/acknowledge')
  acknowledge(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.service.acknowledge(user, id);
  }
}
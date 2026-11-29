import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { AnnouncementsService, AnnouncementInput } from './announcements.service';

export class AnnouncementDto {
  @IsString() @MinLength(3) @MaxLength(160) title: string;
  @IsString() @MinLength(3) @MaxLength(12000) body: string;
  @IsOptional() @IsString() categoryKey?: string;
  @IsOptional() @IsBoolean() isCritical?: boolean;
  @IsOptional() @IsBoolean() publishNow?: boolean;
  @IsOptional() @IsString() scheduledFor?: string;
  @IsOptional() @IsString() expiresAt?: string;
  @IsOptional() @IsBoolean() pinned?: boolean;
  @IsOptional() @IsBoolean() requiresAcknowledgement?: boolean;
  @IsOptional() @IsString() acknowledgementDeadline?: string;
  @IsOptional()
  audience?: { type: 'ALL' | 'HOUSEHOLDS' | 'ROLES'; householdIds?: string[]; roleKeys?: string[] };
}

/** Announcement administration (BRD 7.4). */
@Controller('admin/announcements')
export class AnnouncementsAdminController {
  constructor(private service: AnnouncementsService) {}

  @RequirePermissions('announcements.publish')
  @Get()
  list(@Query('status') status?: string) {
    return this.service.adminList(status);
  }

  @RequirePermissions('announcements.publish')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.adminGet(id);
  }

  @RequirePermissions('announcements.publish')
  @Post()
  create(@CurrentUser() admin: UserContext, @Body() dto: AnnouncementDto) {
    return this.service.create(admin, dto as AnnouncementInput);
  }

  @RequirePermissions('announcements.publish')
  @Put(':id')
  update(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: AnnouncementDto) {
    return this.service.update(admin, id, dto as AnnouncementInput);
  }

  @RequirePermissions('announcements.publish')
  @Post(':id/publish')
  publish(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.service.publish(admin, id);
  }

  @RequirePermissions('announcements.publish')
  @Post(':id/archive')
  archive(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.service.archive(admin, id);
  }

  @RequirePermissions('announcements.publish')
  @Get(':id/stats')
  stats(@Param('id') id: string) {
    return this.service.stats(id);
  }
}
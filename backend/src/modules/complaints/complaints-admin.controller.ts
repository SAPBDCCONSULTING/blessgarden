import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { ComplaintsAdminService } from './complaints-admin.service';

export class AdminTransitionDto {
  @IsIn(['UNDER_REVIEW', 'AWAITING_INFORMATION', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REOPENED'])
  to: string;

  @IsOptional() @IsString() @MaxLength(2000) body?: string;
}

export class AssignDto {
  @IsOptional() @IsString() userId?: string;
  @IsOptional() @IsString() contactId?: string;
  @IsOptional() @IsString() note?: string;
}

export class NoteDto {
  @IsString() @MaxLength(4000) note: string;
}

export class LinkDto {
  @IsString() parentId: string;
  @IsString() duplicateId: string;
}

/** Complaint administration (BRD 8.8, 8.9). */
@Controller('admin/complaints')
export class ComplaintsAdminController {
  constructor(private service: ComplaintsAdminService) {}

  @RequirePermissions('complaints.viewAll')
  @Get()
  list(
    @CurrentUser() admin: UserContext,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('category') categoryKey?: string,
    @Query('location') locationKey?: string,
    @Query('overdue') overdue?: string,
  ) {
    return this.service.list(admin, { q, status, categoryKey, locationKey, overdue: overdue === 'true' });
  }

  @RequirePermissions('complaints.viewAll')
  @Get('dashboard')
  dashboard() {
    return this.service.dashboard();
  }

  @RequirePermissions('complaints.viewAll')
  @Get(':id')
  get(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.service.get(admin, id);
  }

  @RequirePermissions('complaints.manage')
  @Post(':id/transition')
  transition(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: AdminTransitionDto) {
    return this.service.transition(admin, id, dto.to as never, dto.body);
  }

  @RequirePermissions('complaints.manage')
  @Post(':id/note')
  note(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: NoteDto) {
    return this.service.addInternalNote(admin, id, dto.note);
  }

  @RequirePermissions('complaints.manage')
  @Post(':id/assign')
  assign(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: AssignDto) {
    return this.service.assign(admin, id, dto);
  }

  @RequirePermissions('complaints.manage')
  @Post('link-duplicate')
  linkDuplicate(@CurrentUser() admin: UserContext, @Body() dto: LinkDto) {
    return this.service.linkDuplicate(admin, dto.parentId, dto.duplicateId);
  }
}
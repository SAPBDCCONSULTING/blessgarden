import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../../common/decorators/access.decorators';
import { RateLimitService } from '../../common/security/rate-limit.service';
import { UserContext } from '../../common/user-context';
import { RegistrationsService } from './registrations.service';

export class RegistrationConsentsDto {
  @IsBoolean() privacy: boolean;
  @IsBoolean() guidelines: boolean;
  @IsBoolean() aiNotice: boolean;
  @IsBoolean() adult: boolean;
}

export class RegisterDto {
  @IsString() registrationToken: string;

  @IsString() @MinLength(2) @MaxLength(100) fullName: string;

  @IsOptional() @IsString() @MaxLength(120) email?: string;

  @IsString() @MinLength(1) @MaxLength(20) houseNumber: string;

  @IsOptional() @IsString() @MaxLength(30) floor?: string;

  @IsIn(['OWNER', 'TENANT', 'OTHER'])
  relationship: 'OWNER' | 'TENANT' | 'OTHER';

  @IsOptional() @IsString() @MaxLength(500) notes?: string;

  @IsOptional() @IsString() @MaxLength(20) inviteCode?: string;

  @ValidateNested()
  @Type(() => RegistrationConsentsDto)
  consents: RegistrationConsentsDto;
}

export class ApproveDto {
  @IsOptional() @IsString() householdId?: string;
  @IsOptional() @ValidateNested() newHouse?: { houseNumber: string; floor?: string };
  @IsOptional() @IsBoolean() isPrimaryContact?: boolean;
}

export class RejectDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class NoteDto {
  @IsString() @MinLength(2) @MaxLength(2000) note: string;
}

export class ImportDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  entries: { name?: string; phone?: string; houseNumber: string; floor?: string }[];
}

export class InviteCodeDto {
  @IsOptional() @IsString() @MaxLength(20) houseNumber?: string;
  @IsOptional() @IsString() @MaxLength(30) floor?: string;
  @IsOptional() @IsInt() maxUses?: number;
  @IsOptional() @IsInt() days?: number;
}

@Controller()
export class RegistrationsController {
  constructor(
    private registrations: RegistrationsService,
    private limiter: RateLimitService,
  ) {}

  /** Registration itself never grants access to the private community. */
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.registrations.submit({ ...dto, ip: req.ip ?? 'unknown' });
  }

  /** Applicant answers an information request. */
  @Post('registrations/:id/add-info')
  addInfo(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: NoteDto) {
    return this.registrations.addInfo(user.id, id, dto.note);
  }

  // ----- approval workflow (BRD 4.4, 15.3) -----

  @RequirePermissions('users.approve')
  @Get('admin/registrations')
  list(@Query('status') status?: string, @Query('q') q?: string) {
    return this.registrations.list({ status, q });
  }

  @RequirePermissions('users.approve')
  @Get('admin/registrations/:id')
  get(@Param('id') id: string) {
    return this.registrations.get(id);
  }

  @RequirePermissions('users.approve')
  @Post('admin/registrations/:id/approve')
  approve(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ApproveDto) {
    return this.registrations.approve(admin, id, dto);
  }

  @RequirePermissions('users.approve')
  @Post('admin/registrations/:id/reject')
  reject(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: RejectDto) {
    return this.registrations.reject(admin, id, dto.reason);
  }

  @RequirePermissions('users.approve')
  @Post('admin/registrations/:id/request-info')
  requestInfo(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: NoteDto) {
    return this.registrations.requestInfo(admin, id, dto.note);
  }

  @RequirePermissions('users.manage')
  @Post('admin/registrations/import-list')
  importList(@CurrentUser() admin: UserContext, @Body() dto: ImportDto) {
    return this.registrations.importList(admin, dto.entries);
  }

  // ----- invite codes -----

  @RequirePermissions('users.manage')
  @Post('admin/invite-codes')
  createCode(@CurrentUser() admin: UserContext, @Body() dto: InviteCodeDto) {
    return this.registrations.createInviteCode(admin, dto);
  }

  @RequirePermissions('users.manage')
  @Get('admin/invite-codes')
  listCodes() {
    return this.registrations.listCodes();
  }

  @RequirePermissions('users.manage')
  @Post('admin/invite-codes/:id/deactivate')
  deactivate(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.registrations.deactivateCode(admin, id);
  }
}

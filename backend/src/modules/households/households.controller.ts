import { Body, Controller, Get, Param, Patch, Post, Query, Delete } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { HouseholdsService } from './households.service';

export class CreateHouseholdDto {
  @IsString() @MinLength(1) @MaxLength(20)
  houseNumber: string;

  @IsOptional() @IsString() @MaxLength(30)
  floor?: string;

  @IsOptional() @IsString() @MaxLength(500)
  notes?: string;
}

export class UpdateHouseholdDto {
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() isVacant?: boolean;
  @IsOptional() @IsString() leaseEndsAt?: string | null;
  @IsOptional()
  emergencyContact?: { name?: string; phone?: string; relation?: string; note?: string } | null;
}

export class AddMemberDto {
  @IsString() userId: string;

  @IsIn(['OWNER', 'TENANT', 'OTHER'])
  relationship: 'OWNER' | 'TENANT' | 'OTHER';

  @IsOptional() @IsBoolean() isPrimaryContact?: boolean;
}

/** Household administration (BRD 15.3). */
@Controller('admin')
export class HouseholdsController {
  constructor(private households: HouseholdsService) {}

  @RequirePermissions('users.viewDetails')
  @Get('households')
  list(@Query('q') q?: string, @Query('vacant') vacant?: string) {
    return this.households.list({ q, vacant: vacant === undefined ? undefined : vacant === 'true' });
  }

  @RequirePermissions('users.viewDetails')
  @Get('households/leases-soon')
  leasesSoon(@Query('days') days?: string) {
    return this.households.leasesEndingSoon(days ? Number(days) : undefined);
  }

  @RequirePermissions('users.viewDetails')
  @Get('households/:id')
  get(@Param('id') id: string) {
    return this.households.get(id);
  }

  @RequirePermissions('users.manage')
  @Post('households')
  create(@CurrentUser() admin: UserContext, @Body() dto: CreateHouseholdDto) {
    return this.households.create(admin, dto);
  }

  @RequirePermissions('users.manage')
  @Patch('households/:id')
  update(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: UpdateHouseholdDto) {
    return this.households.update(admin, id, dto);
  }

  @RequirePermissions('users.manage')
  @Post('households/:id/members')
  addMember(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: AddMemberDto) {
    return this.households.addMember(admin, id, dto);
  }

  @RequirePermissions('users.manage')
  @Delete('households/:id/members/:membershipId')
  removeMember(@CurrentUser() admin: UserContext, @Param('membershipId') membershipId: string) {
    return this.households.removeMember(admin, membershipId);
  }
}

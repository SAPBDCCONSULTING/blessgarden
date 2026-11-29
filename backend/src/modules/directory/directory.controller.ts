import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { DirectoryService } from './directory.service';

export class SuggestContactDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsString() @MinLength(2) @MaxLength(80) category: string;
  @IsString() @MaxLength(20) phone: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class ContactDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsString() @MinLength(2) @MaxLength(80) category: string;
  @IsString() @MaxLength(20) phone: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsIn(['COMMUNITY_LISTED', 'RESIDENT_RECOMMENDED', 'VERIFIED_PROVIDER'])
  trustLabel: 'COMMUNITY_LISTED' | 'RESIDENT_RECOMMENDED' | 'VERIFIED_PROVIDER';
}

export class EmergencyNumberDto {
  @IsOptional() @IsString() id?: string;
  @IsString() @MinLength(2) @MaxLength(120) label: string;
  @IsString() @MaxLength(20) phone: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
  @IsOptional() @IsBoolean() isNational?: boolean;
  @IsOptional() @MinLength(0) sortOrder?: number;
}

/** Directory endpoints (BRD 11). */
@Controller()
export class DirectoryController {
  constructor(private directory: DirectoryService) {}

  @Get('directory/residents')
  residents(@CurrentUser() user: UserContext) {
    return this.directory.listResidents(user);
  }

  @Get('directory/contacts')
  contacts(@CurrentUser() user: UserContext, @Query('category') category?: string, @Query('q') q?: string) {
    return this.directory.listContacts(user, { category, q });
  }

  @Post('directory/contacts/suggest')
  suggest(@CurrentUser() user: UserContext, @Body() dto: SuggestContactDto) {
    return this.directory.suggestContact(user, dto);
  }

  @Get('directory/emergency')
  emergency() {
    return this.directory.emergencyNumbers();
  }

  // ----- admin -----

  @RequirePermissions('directory.manage')
  @Get('admin/contacts')
  adminContacts(@Query('status') status?: string) {
    return this.directory.adminContacts(status);
  }

  @RequirePermissions('directory.manage')
  @Post('admin/contacts')
  createContact(@CurrentUser() admin: UserContext, @Body() dto: ContactDto) {
    return this.directory.createContact(admin, dto);
  }

  @RequirePermissions('directory.manage')
  @Put('admin/contacts/:id')
  updateContact(@Param('id') id: string, @Body() dto: Partial<ContactDto>) {
    return this.directory.updateContact(id, dto);
  }

  @RequirePermissions('directory.manage')
  @Delete('admin/contacts/:id')
  deleteContact(@Param('id') id: string) {
    return this.directory.deleteContact(id);
  }

  @RequirePermissions('directory.manage')
  @Post('admin/contacts/:id/approve')
  approveSuggestion(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.directory.approveSuggestion(admin, id);
  }

  @RequirePermissions('directory.manage')
  @Post('admin/emergency-numbers')
  upsertEmergencyNumber(@CurrentUser() admin: UserContext, @Body() dto: EmergencyNumberDto) {
    return this.directory.upsertEmergencyNumber(admin, dto);
  }

  @RequirePermissions('directory.manage')
  @Delete('admin/emergency-numbers/:id')
  deleteEmergencyNumber(@Param('id') id: string) {
    return this.directory.deleteEmergencyNumber(id);
  }
}
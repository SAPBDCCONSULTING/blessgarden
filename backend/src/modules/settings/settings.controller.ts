import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min, MinLength } from 'class-validator';
import { PrismaService } from '../../database/prisma.module';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { ApiError } from '../../common/http-errors';
import { audit } from '../../common/audit-helpers';
import { SettingsService, CategoryType } from './settings.service';

export class CategoryDto {
  @IsString() @Matches(/^[a-z0-9-]{2,40}$/)
  key: string;

  @IsString() @MinLength(2)
  nameEn: string;

  @IsString() @MinLength(1)
  nameHi: string;

  @IsOptional() @IsInt() @Min(0) @Max(10000)
  sortOrder?: number;

  @IsOptional() @IsBoolean()
  active?: boolean;

  @IsOptional() @IsInt() @Min(1) @Max(5040)
  defaultResolutionHours?: number;
}

export class UpdateCategoryDto {
  @IsOptional() @IsString() nameEn?: string;
  @IsOptional() @IsString() nameHi?: string;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsInt() @Min(1) defaultResolutionHours?: number;
}

export class UpdateSettingsDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() unitFormat?: 'HOUSE_ONLY' | 'HOUSE_FLOOR';
  @IsOptional() @IsBoolean() registrationEnabled?: boolean;
  @IsOptional() @IsBoolean() requireInvite?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(20) moderationReportThreshold?: number;
  @IsOptional() @IsInt() @Min(1) @Max(50) smallGroupMinCount?: number;
  @IsOptional() @IsInt() @Min(1) @Max(2160) defaultSlaHours?: number;
  @IsOptional() @IsBoolean() digestRequiresReview?: boolean;
  @IsOptional() @IsString() grievanceContact?: string;
  [key: string]: unknown;
}

const CATEGORY_TYPES: CategoryType[] = [
  'post', 'announcement', 'complaint', 'complaint-location',
  'activity', 'listing', 'document',
];

function validCategory(type: string): CategoryType {
  const t = CATEGORY_TYPES.find((c) => c === type);
  if (!t) throw ApiError.badRequest(`Unknown category type "${type}".`);
  return t;
}

@Controller()
export class SettingsController {
  constructor(
    private settingsSvc: SettingsService,
    private prisma: PrismaService,
  ) {}

  /** Community identity, shown on login/registration screens. */
  @Public()
  @Get('settings')
  async publicSettings() {
    return this.settingsSvc.publicInfo();
  }

  /** Active categories for form dropdowns. */
  @Get('categories/:type')
  listCategories(@Param('type') type: string) {
    return this.settingsSvc.listCategories(validCategory(type));
  }

  @RequirePermissions('settings.manage')
  @Get('admin/settings')
  async adminSettings() {
    return this.settingsSvc.getSettings();
  }

  @RequirePermissions('settings.manage')
  @Patch('admin/settings')
  async updateSettings(@CurrentUser() user: UserContext, @Body() dto: UpdateSettingsDto) {
    const before = await this.settingsSvc.getSettings();
    const after = await this.settingsSvc.update(user.id, dto);
    await audit(this.prisma, {
      action: 'settings.update',
      byId: user.id,
      byName: user.fullName,
      targetType: 'CommunitySettings',
      targetId: '1',
      before,
      after,
    });
    return after;
  }

  @RequirePermissions('settings.categories.manage')
  @Post('admin/categories/:type')
  createCategory(@Param('type') type: string, @Body() dto: CategoryDto) {
    return this.settingsSvc.createCategory(validCategory(type), dto);
  }

  @RequirePermissions('settings.categories.manage')
  @Patch('admin/categories/:type/:key')
  updateCategory(
    @Param('type') type: string,
    @Param('key') key: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.settingsSvc.updateCategory(validCategory(type), key, dto);
  }

  @RequirePermissions('settings.categories.manage')
  @Delete('admin/categories/:type/:key')
  deleteCategory(@Param('type') type: string, @Param('key') key: string) {
    return this.settingsSvc.deleteCategory(validCategory(type), key);
  }
}


import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ArrayNotEmpty, IsArray, IsIn, IsString } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/access.decorators';
import { assertRecentVerification } from '../../common/audit-helpers';
import { UserContext } from '../../common/user-context';
import { RolesService } from './roles.service';

export class AssignRolesDto {
  @IsArray() @ArrayNotEmpty() @IsString({ each: true })
  roleKeys: string[];
}

export class UpdateRolePermissionsDto {
  @IsArray() @IsString({ each: true })
  permissionKeys: string[];
}

@Controller()
export class RolesController {
  constructor(private roles: RolesService) {}

  /** Roles + assigned permission keys (readonly view for admins). */
  @RequireAnyPermission('roles.manage', 'users.viewDetails', 'audit.view')
  @Get('admin/roles')
  listRoles() {
    return this.roles.listRoles();
  }

  @RequireAnyPermission('roles.manage', 'users.viewDetails', 'audit.view')
  @Get('admin/permissions')
  listPermissions() {
    return this.roles.listPermissions();
  }

  /** Sensitive — requires fresh OTP verification (BRD 4.1). */
  @RequirePermissions('roles.manage')
  @Post('admin/users/:id/roles')
  assignRoles(
    @CurrentUser() admin: UserContext,
    @Param('id') userId: string,
    @Body() dto: AssignRolesDto,
  ) {
    assertRecentVerification(admin);
    return this.roles.assignRoles(admin, userId, dto.roleKeys);
  }

  @RequirePermissions('roles.manage')
  @Put('admin/roles/:key/permissions')
  updateRolePermissions(
    @CurrentUser() admin: UserContext,
    @Param('key') roleKey: string,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    assertRecentVerification(admin);
    return this.roles.updateRolePermissions(admin, roleKey, dto.permissionKeys);
  }
}

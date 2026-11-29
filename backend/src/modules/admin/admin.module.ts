import { Controller, Get, Module } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { AdminService } from './admin.service';

@Controller('admin')
export class AdminController {
  constructor(private admin: AdminService) {}

  /** Operational dashboard — metrics only relevant to the admin's role. */
  @RequireAnyPermission('users.viewDetails', 'complaints.viewAll', 'moderation.act', 'audit.view', 'ai.review')
  @Get('dashboard')
  dashboard(@CurrentUser() user: UserContext) {
    return this.admin.dashboard(user);
  }
}

@Module({
  providers: [AdminService],
  controllers: [AdminController],
  exports: [AdminService],
})
export class AdminModule {}
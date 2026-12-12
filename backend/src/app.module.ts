import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { PrismaModule } from './database/prisma.module';
import { BcCommonModule } from './common/bc-common.module';
import { HttpErrorFilter } from './common/filters/http-error.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { SessionAuthGuard, PermissionsGuard } from './common/security/guards';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { makeOriginCheckMiddleware } from './common/middleware/origin-check.middleware';
import { configuredOrigins } from './common/allowed-origins';

import { env } from './config/env';

// integrations
import { SmsModule } from './integrations/sms/sms.module';
import { EmailModule } from './integrations/email/email.module';
import { AiProviderModule } from './integrations/ai/ai-provider.module';
import { PushModule } from './integrations/push/push.module';

// infrastructure
import { JobsModule } from './modules/jobs/jobs.module';
import { HealthModule } from './modules/health/health.module';

// feature modules
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { HouseholdsModule } from './modules/households/households.module';
import { RegistrationsModule } from './modules/registrations/registrations.module';
import { SettingsModule } from './modules/settings/settings.module';
import { FilesModule } from './modules/files/files.module';
import { AuditModule } from './modules/audit/audit.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { CommunityModule } from './modules/community/community.module';
import { AnnouncementsModule } from './modules/announcements/announcements.module';
import { ComplaintsModule } from './modules/complaints/complaints.module';
import { ActivitiesModule } from './modules/activities/activities.module';
import { BoardModule } from './modules/board/board.module';
import { DirectoryModule } from './modules/directory/directory.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { SearchModule } from './modules/search/search.module';
import { AiModule } from './modules/ai/ai.module';
import { AdminModule } from './modules/admin/admin.module';

/**
 * BlockCircle backend — one modular monolith, one process (BRD 19.1).
 * Each module owns its controller, service, data access and permissions.
 */
@Module({
  imports: [
    PrismaModule,
    BcCommonModule,
    HealthModule,
    SmsModule,
    EmailModule,
    AiProviderModule,
    PushModule,
    JobsModule,
    SettingsModule,
    RolesModule,
    AuthModule,
    UsersModule,
    HouseholdsModule,
    RegistrationsModule,
    FilesModule,
    AuditModule,
    NotificationsModule,
    CommunityModule,
    AnnouncementsModule,
    ComplaintsModule,
    ActivitiesModule,
    BoardModule,
    DirectoryModule,
    DocumentsModule,
    ModerationModule,
    SearchModule,
    AiModule,
    AdminModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: HttpErrorFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
    // CSRF: origins allowed to make state-changing requests (incl. Vercel URLs).
    const allowed = configuredOrigins(env().CORS_ORIGIN, env().APP_URL, env().API_URL);
    consumer.apply(makeOriginCheckMiddleware(allowed)).forRoutes('*');
  }
}

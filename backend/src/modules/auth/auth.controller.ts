import { Body, Controller, Delete, Get, HttpException, HttpStatus, Param, Post, Req, Res } from '@nestjs/common';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Request, Response } from 'express';
import { PrismaService } from '../../database/prisma.module';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/access.decorators';
import { ApiError } from '../../common/http-errors';
import { SESSION_COOKIE, UserContext } from '../../common/user-context';
import { setSessionCookie, clearSessionCookie } from '../../common/security/cookies';
import { AuthService } from './auth.service';
import { env } from '../../config/env';

export class RequestOtpDto {
  @IsString() @MinLength(6) @MaxLength(20)
  phone: string;
}

export class VerifyOtpDto {
  @IsString() @MinLength(6) @MaxLength(20)
  phone: string;

  @IsString() @Matches(/^\d{6}$/)
  code: string;
}

export class QuickLoginDto {
  @IsString() @MinLength(2)
  seedKey: string;

  @IsOptional() @IsString()
  otp?: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private auth: AuthService,
    private prisma: PrismaService,
  ) {}

  @Public()
  @Post('otp/request')
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req: Request) {
    return this.auth.requestOtp(dto.phone, clientIp(req));
  }

  @Public()
  @Post('otp/verify')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyOtp(dto.phone, dto.code, clientIp(req), req.headers['user-agent']);
    if (result.status === 'authenticated') {
      setSessionCookie(res, result.token, result.ttlMs);
      return { status: result.status, user: publicMe(result.user) };
    }
    if (result.status === 'registration') {
      return { status: 'registration', registrationToken: result.registrationToken };
    }
    return { status: result.status };
  }

  @Post('re-verify')
  reVerify(
    @CurrentUser() user: UserContext,
    @Body() dto: VerifyOtpDto,
    @Req() req: Request & { sessionId?: string },
  ) {
    return this.auth.reVerify(user, dto.phone, dto.code, clientIp(req), req.sessionId!);
  }

  @Post('logout')
  async logout(@Req() req: Request & { sessionId?: string }, @Res({ passthrough: true }) res: Response) {
    const cookie = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    await this.auth.logout(cookie, req.sessionId);
    clearSessionCookie(res);
    return { ok: true };
  }

  @Get('me')
  async me(@CurrentUser() user: UserContext) {
    const household = user.householdId
      ? await this.prisma.household.findUnique({
          where: { id: user.householdId },
          select: { houseNumber: true, floor: true, emergencyContact: { select: { id: true } } },
        })
      : null;
    return {
      ...publicMe(user),
      household: household
        ? {
            houseNumber: household.houseNumber,
            floor: household.floor,
            hasEmergencyContact: !!household.emergencyContact,
          }
        : null,
    };
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: UserContext) {
    return this.auth.listSessions(user.id);
  }

  @Delete('sessions/:id')
  revokeSession(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.auth.revokeSession(user.id, id);
  }

  @Post('logout-all')
  async logoutAll(@CurrentUser() user: UserContext, @Res({ passthrough: true }) res: Response) {
    await this.auth.revokeAllSessions(user.id);
    clearSessionCookie(res);
    return { ok: true };
  }

  // ----- development quick login (BRD 24.4) -----

  @Public()
  @Get('dev/quick-login')
  async devPersonas() {
    assertDevQuickLogin();
    const users = await this.prisma.user.findMany({
      where: { isSeedAccount: true },
      select: {
        seedKey: true,
        fullName: true,
        status: true,
        roles: { select: { key: true } },
        language: true,
        householdMembers: {
          where: { leftAt: null },
          select: { household: { select: { houseNumber: true, floor: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return users
      .filter((u) => u.seedKey)
      .map((u) => ({
        seedKey: u.seedKey,
        fullName: u.fullName,
        status: u.status,
        roles: u.roles.map((r) => r.key),
        language: u.language,
        house: u.householdMembers[0]
          ? `${u.householdMembers[0].household.houseNumber}${u.householdMembers[0].household.floor ? ' · ' + u.householdMembers[0].household.floor : ''}`
          : null,
      }));
  }

  @Public()
  @Post('dev/quick-login')
  async devQuickLogin(@Body() dto: QuickLoginDto, @Res({ passthrough: true }) res: Response) {
    assertDevQuickLogin();
    const user = await this.prisma.user.findFirst({
      where: { seedKey: dto.seedKey, status: 'ACTIVE' },
    });
    if (!user) throw ApiError.notFound('Seed persona');
    const created = await this.auth.createSession(user, 'quick-login', 'dev quick login');
    setSessionCookie(res, created.token, created.ttlMs);
    return { status: 'authenticated', user: publicMe(created.context) };
  }
}

function assertDevQuickLogin(): void {
  if (env().NODE_ENV === 'production' || !env().DEV_QUICK_LOGIN) {
    throw new HttpException(
      { code: 'FORBIDDEN', message: 'Quick login is available in development only.' },
      HttpStatus.FORBIDDEN,
    );
  }
}

export function publicMe(user: UserContext) {
  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    language: user.language,
    uiLargeText: user.uiLargeText,
    roles: user.roles,
    roleNames: user.roleNames,
    isSuperAdmin: user.isSuperAdmin,
    isCommitteeAdmin: user.isCommitteeAdmin,
    isModerator: user.isModerator,
    committeeDesignation: user.committeeDesignation,
    houseLabel: user.houseLabel,
    isPrimaryContact: user.isPrimaryContact,
    permissions: [...user.permissionKeys].sort(),
  };
}

function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.ip ?? 'unknown';
}


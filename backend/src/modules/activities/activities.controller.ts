import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { ActivitiesService, ActivityInput } from './activities.service';

export class ActivityDto {
  @IsString() @MinLength(3) @MaxLength(140) title: string;
  @IsString() @MinLength(3) @MaxLength(6000) description: string;
  @IsOptional() @IsString() categoryKey?: string;
  @IsString() startsAt: string;
  @IsOptional() @IsString() endsAt?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() organizer?: string;
  @IsOptional() @IsString() participationInfo?: string;
  @IsOptional() @IsBoolean() requiresRsvp?: boolean;
  @IsOptional() @IsBoolean() requiresVolunteers?: boolean;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => Object)
  volunteerSlots?: { title: string; description?: string; capacity: number }[];
}

export class SuggestDto {
  @IsString() @MinLength(3) @MaxLength(140) title: string;
  @IsString() @MinLength(3) @MaxLength(4000) description: string;
  @IsOptional() @IsString() categoryKey?: string;
  @IsOptional() @IsString() proposedFor?: string;
}

export class ParkRequestDto {
  @IsString() date: string;
  @IsString() startTime: string;
  @IsString() endTime: string;
  @IsString() @MinLength(3) @MaxLength(500) purpose: string;
  @IsOptional() @IsInt() expectedGuests?: number;
}

@Controller('activities')
export class ActivitiesController {
  constructor(private service: ActivitiesService) {}

  @Get()
  list(@Query('upcoming') upcoming?: string, @Query('past') past?: string, @Query('category') category?: string) {
    return this.service.list({
      upcoming: upcoming === 'true' ? true : undefined,
      past: past === 'true' ? true : undefined,
      categoryKey: category,
    });
  }

  @Get('mine')
  myRegistrations(@CurrentUser() user: UserContext) {
    return this.service.list({});
  }

  @Post('suggest')
  suggest(@CurrentUser() user: UserContext, @Body() dto: SuggestDto) {
    return this.service.suggest(user, dto);
  }

  @Get('suggestions/mine')
  mySuggestions(@CurrentUser() user: UserContext) {
    return this.service.mySuggestions(user);
  }

  @Post('park/request')
  requestPark(@CurrentUser() user: UserContext, @Body() dto: ParkRequestDto) {
    return this.service.requestPark(user, dto);
  }

  @Get('park/my')
  myParkRequests(@CurrentUser() user: UserContext) {
    return this.service.myParkRequests(user);
  }

  @Get(':id')
  get(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.service.get(user, id);
  }

  @Post(':id/rsvp')
  rsvp(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() body: { going: boolean }) {
    return this.service.rsvp(user, id, body.going);
  }

  @Post(':id/volunteer')
  volunteer(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() body: { slotId: string | null }) {
    return this.service.volunteer(user, id, body.slotId ?? null);
  }
}
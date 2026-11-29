import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength, IsArray } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserContext } from '../../common/user-context';
import { ComplaintsService } from './complaints.service';

export class CreateComplaintDto {
  @IsString() @MinLength(3) @MaxLength(140) title: string;
  @IsString() @MinLength(5) @MaxLength(8000) description: string;
  @IsOptional() @IsString() categoryKey?: string;
  @IsOptional() @IsString() locationKey?: string;
  @IsIn(['PRIVATE', 'COMMUNITY']) visibility: 'PRIVATE' | 'COMMUNITY';
  @IsIn(['LOW', 'MEDIUM', 'HIGH']) urgency: 'LOW' | 'MEDIUM' | 'HIGH';
  @IsOptional() @IsString() involvesHouseholdId?: string;
  @IsOptional() @IsString() @MaxLength(800) involvesNote?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) fileIds?: string[];
}

export class TransitionDto {
  @IsIn(['UNDER_REVIEW', 'AWAITING_INFORMATION', 'RESOLVED', 'CLOSED', 'REOPENED'])
  to: 'UNDER_REVIEW' | 'AWAITING_INFORMATION' | 'RESOLVED' | 'CLOSED' | 'REOPENED';

  @IsOptional() @IsString() @MaxLength(2000) body?: string;
}

/** Resident complaint endpoints (BRD 8.4, 8.7). */
@Controller('complaints')
export class ComplaintsController {
  constructor(private service: ComplaintsService) {}

  @Post()
  create(@CurrentUser() user: UserContext, @Body() dto: CreateComplaintDto) {
    return this.service.create(user, dto);
  }

  @Get('mine')
  mine(@CurrentUser() user: UserContext, @Query('status') status?: string) {
    return this.service.listMine(user, status);
  }

  @Get('shared')
  shared(@Query('status') status?: string) {
    return this.service.listShared(status);
  }

  @Get(':id')
  get(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.service.get(user, id);
  }

  @Post(':id/comments')
  comment(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() body: { body: string }) {
    return this.service.addComment(user, id, body.body);
  }

  @Post(':id/follow')
  follow(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.service.follow(user, id);
  }

  @Post(':id/transition')
  transition(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: TransitionDto) {
    return this.service.transition(user, id, dto.to as never, dto.body);
  }
}
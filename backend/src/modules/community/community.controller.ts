import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, IsInt, Length, MaxLength, MinLength, IsArray, ValidateNested, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserContext } from '../../common/user-context';
import { PostsService, CreatePollInput } from './posts.service';
import { CommentsService } from './comments.service';
import { PollsService } from './polls.service';

export class CreatePostDto {
  @IsString() @MinLength(3) @MaxLength(120) title: string;
  @IsString() @MinLength(3) @MaxLength(8000) body: string;
  @IsOptional() @IsString() categoryKey?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) fileIds?: string[];
  @IsOptional() @ValidateNested() poll?: CreatePollInput;
}

export class UpdatePostDto {
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MaxLength(8000) body?: string;
  @IsOptional() @IsString() categoryKey?: string;
}

export class CommentDto {
  @IsString() @MinLength(1) @MaxLength(4000) body: string;
  @IsOptional() @IsString() parentId?: string;
}

export class VoteDto {
  @IsArray() @IsString({ each: true }) optionIds: string[];
}

export class ReportDto {
  @IsIn(['POST', 'COMMENT', 'LISTING']) targetType: 'POST' | 'COMMENT' | 'LISTING';
  @IsString() targetId: string;
  @IsIn(['SPAM', 'ABUSIVE', 'PERSONAL_INFO', 'MISLEADING', 'OTHER']) reason: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

/** Community and discussion endpoints (BRD 6). */
@Controller()
export class CommunityController {
  constructor(
    private posts: PostsService,
    private commentsSvc: CommentsService,
    private polls: PollsService,
  ) {}

  @Get('posts')
  list(
    @CurrentUser() user: UserContext,
    @Query('category') category?: string,
    @Query('q') q?: string,
    @Query('after') after?: string,
    @Query('mine') mine?: string,
  ) {
    return this.posts.list(user, { categoryKey: category, q, after, mine: mine === 'true' });
  }

  @Get('posts/bookmarks')
  bookmarks(@CurrentUser() user: UserContext) {
    return this.posts.bookmarks(user);
  }

  @Get('posts/:id')
  get(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.posts.get(user, id);
  }

  @Post('posts')
  create(@CurrentUser() user: UserContext, @Body() dto: CreatePostDto) {
    return this.posts.create(user, dto);
  }

  @Put('posts/:id')
  update(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: UpdatePostDto) {
    return this.posts.update(user, id, dto);
  }

  @Delete('posts/:id')
  remove(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.posts.remove(user, id);
  }

  @Post('posts/:id/react')
  react(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() body: { kind?: string }) {
    return this.posts.react(user, id, body.kind ?? 'like');
  }

  @Post('posts/:id/bookmark')
  bookmark(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.posts.toggleBookmark(user, id);
  }

  @Get('posts/:id/comments')
  comments(@Param('id') id: string) {
    return this.commentsSvc.list(id);
  }

  @Post('posts/:id/comments')
  addComment(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.commentsSvc.add(user, id, dto.body, dto.parentId);
  }

  @Delete('comments/:id')
  removeComment(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.commentsSvc.remove(user, id);
  }

  @Post('polls/:id/vote')
  vote(@CurrentUser() user: UserContext, @Param('id') id: string, @Body() dto: VoteDto) {
    return this.polls.vote(user, id, dto.optionIds);
  }

  @Get('polls/:id/results')
  results(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.polls.results(user, id);
  }

  @Post('polls/:id/close')
  closePoll(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.polls.close(user, id);
  }

  @Post('reports')
  report(@CurrentUser() user: UserContext, @Body() dto: ReportDto) {
    return this.commentsSvc.report(user, dto.targetType, dto.targetId, dto.reason, dto.note);
  }
}
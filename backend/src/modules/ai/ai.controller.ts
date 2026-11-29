import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { PrismaService } from '../../database/prisma.module';
import { AssistantService } from './assistant.service';
import { ComplaintAiService } from './complaint-ai.service';
import { ContentAiService } from './content-ai.service';
import { AiManager } from './ai.manager';

export class AskDto {
  @IsString() @MinLength(3) @MaxLength(2000)
  question: string;
}

export class TranslateDto {
  @IsString() @MaxLength(8000)
  text: string;

  @IsIn(['EN', 'HI'])
  target: 'EN' | 'HI';
}

export class DraftDto {
  @IsString() @MinLength(3) @MaxLength(6000)
  notes: string;
}

export class ToneDto {
  @IsString() @MinLength(3) @MaxLength(4000)
  text: string;
}

/** AI endpoints (BRD 14) — assistant + form assistance + reviewed drafting. */
@Controller('ai')
export class AiController {
  constructor(
    private prisma: PrismaService,
    private assistant: AssistantService,
    private complaintAi: ComplaintAiService,
    private contentAi: ContentAiService,
  ) {}

  /** The community assistant (permission-bound, cited answers). */
  @Post('assistant/ask')
  async ask(@CurrentUser() user: UserContext, @Body() dto: AskDto) {
    const answer = await this.assistant.ask(user, dto.question);
    if (!answer) {
      // AI unavailable — keyword fallback hint (BRD 14.7 fallback column).
      return {
        answer: 'The assistant is switched off right now. Try the search page instead.',
        citations: [],
        fallback: true as const,
      };
    }
    return answer;
  }

  /** complaint_classify inside the complaint form. */
  @Post('complaints/classify')
  async classify(@CurrentUser() user: UserContext, @Body() dto: DraftDto) {
    const categories = await this.prisma.complaintCategory.findMany({ where: { active: true } });
    const result = await this.complaintAi.classifyComplaint(user.id, dto.notes, categories);
    if (!result?.value) return { fallback: true as const };
    return { ...result.value, aiGenerated: true as const };
  }

  /** complaint_duplicates — suggestions only; people decide. */
  @Get('complaints/:id/duplicates')
  async duplicates(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return { duplicates: (await this.complaintAi.findComplaintDuplicates(user?.id ?? null, id)) ?? [] };
  }

  /** listing_assist inside the board form. */
  @Post('listings/assist')
  async listingAssist(@CurrentUser() user: UserContext, @Body() dto: DraftDto) {
    const types = ['BUY', 'SELL', 'GIVE_AWAY', 'BORROW', 'LEND', 'LOOKING_FOR', 'HELP_NEEDED', 'HELP_OFFERED', 'SERVICE_RECOMMENDATION'];
    const result = await this.contentAi.assistListing(user.id, dto.notes, types);
    if (!result?.value) return { fallback: true as const };
    return { ...result.value, aiGenerated: true as const };
  }

  /** tone_nudge before submitting an angry complaint/post (ignorable). */
  @Post('content/tone-nudge')
  async toneNudge(@CurrentUser() user: UserContext, @Body() dto: ToneDto) {
    const result = await this.contentAi.toneNudge(user.id, dto.text);
    if (!result?.value || result.value.calmVersion === dto.text) return { offered: false as const };
    return { offered: true as const, calmVersion: result.value.calmVersion, aiGenerated: true as const };
  }

  // ----- admin-reviewed drafting (BRD 14.4) -----

  @RequirePermissions('announcements.publish')
  @Post('announcements/draft')
  async draftAnnouncement(@CurrentUser() user: UserContext, @Body() dto: DraftDto) {
    const categories = await this.prisma.announcementCategory.findMany({ where: { active: true } });
    const result = await this.contentAi.draftAnnouncement(user.id, dto.notes, categories, user.language);
    if (!result?.value) return { fallback: true as const };
    return { ...result.value, aiGenerated: true as const };
  }

  @RequirePermissions('announcements.publish')
  @Post('translate')
  translate(@CurrentUser() user: UserContext, @Body() dto: TranslateDto) {
    return this.contentAi.translate(user.id, dto.text, dto.target);
  }

  @RequirePermissions('activities.manage')
  @Post('activities/draft')
  async draftActivity(@CurrentUser() user: UserContext, @Body() dto: DraftDto) {
    const [title, ...rest] = dto.notes.split(/\n|\./);
    const result = await this.contentAi.draftActivity(user.id, (title ?? 'Activity').trim(), rest.join(' '));
    if (!result?.value) return { fallback: true as const };
    return { ...result.value, aiGenerated: true as const };
  }

  @RequireAnyPermission('documents.manage', 'ai.review')
  @Post('documents/minutes-draft')
  minutesDraft(@CurrentUser() user: UserContext, @Body() dto: DraftDto) {
    return this.contentAi.draftMinutes(user.id, dto.notes);
  }
}

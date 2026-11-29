import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';

/**
 * Poll voting (BRD 6.4): per-person or per-household counting, anonymous
 * separation (who voted stored apart from what was chosen), committee-only
 * polls, Committee Decision polls with a quorum, and closure.
 */
@Injectable()
export class PollsService {
  constructor(private prisma: PrismaService) {}

  async vote(user: UserContext, pollId: string, optionIds: string[]) {
    const poll = await this.prisma.poll.findUnique({
      where: { id: pollId },
      include: { options: true, participations: true },
    });
    if (!poll) throw ApiError.notFound('Poll');
    if (poll.status !== 'OPEN' || (poll.deadline && poll.deadline < new Date())) {
      throw ApiError.conflict('This poll has closed.');
    }
    if (poll.isCommitteeOnly && !(user.isCommitteeAdmin || user.isSuperAdmin)) {
      throw ApiError.forbidden('This poll is for the committee only.');
    }
    const validIds = new Set(poll.options.map((o) => o.id));
    if (optionIds.length === 0 || optionIds.some((id) => !validIds.has(id))) {
      throw ApiError.badRequest('Choose a valid option.');
    }
    if (poll.selection === 'SINGLE' && optionIds.length !== 1) {
      throw ApiError.badRequest('This poll allows a single choice.');
    }

    // Dedupe: per-person or per-household (BRD 6.4).
    const already = poll.participations.find(
      (p) =>
        p.userId === user.id ||
        (poll.counting === 'PER_HOUSEHOLD' && p.householdId && p.householdId === user.householdId),
    );
    if (already) throw ApiError.conflict('You have already voted in this poll.');

    await this.prisma.$transaction(async (tx) => {
      await tx.pollParticipation.create({
        data: {
          pollId,
          userId: user.id,
          householdId: poll.counting === 'PER_HOUSEHOLD' ? user.householdId : null,
        },
      });
      // Anonymous polls store only the chosen option, never who (BRD 6.4).
      await tx.pollVote.createMany({
        data: optionIds.map((optionId) => ({ pollId, optionId })),
      });
    });
    return { ok: true };
  }

  async results(user: UserContext, pollId: string) {
    const poll = await this.prisma.poll.findUnique({
      where: { id: pollId },
      include: {
        options: { include: { _count: { select: { votes: true } } } },
        participations: true,
      },
    });
    if (!poll) throw ApiError.notFound('Poll');

    const voted = poll.participations.some(
      (p) => p.userId === user.id || (p.householdId && p.householdId === user.householdId),
    );
    const closed = poll.status !== 'OPEN' || (poll.deadline && poll.deadline < new Date());
    const allow =
      poll.showResults === 'SHOW_ALWAYS' ||
      (poll.showResults === 'AFTER_VOTE' && voted) ||
      (poll.showResults === 'AFTER_CLOSE' && closed) ||
      user.isCommitteeAdmin || user.isSuperAdmin;

    const total = poll.options.reduce((s, o) => s + o._count.votes, 0);
    let metQuorum: boolean | null = null;
    if (poll.type === 'COMMITTEE_DECISION' && poll.quorum) {
      const participants = poll.counting === 'PER_HOUSEHOLD'
        ? new Set(poll.participations.map((p) => p.householdId).filter(Boolean)).size
        : poll.participations.length;
      const households = await this.prisma.household.count();
      const base = poll.counting === 'PER_HOUSEHOLD' ? households : await this.prisma.user.count({ where: { status: 'ACTIVE' } });
      metQuorum = participants >= base * (poll.quorum / 100);
    }

    return {
      poll: { ...poll, options: undefined, participations: undefined },
      voted,
      closed,
      resultsVisible: allow,
      options: allow
        ? poll.options.map((o) => ({ id: o.id, text: o.text, votes: o._count.votes, percent: total ? Math.round((o._count.votes / total) * 100) : 0 }))
        : poll.options.map((o) => ({ id: o.id, text: o.text })),
      participants: allowedParticipantCount(poll, user),
      quorumMet: metQuorum,
      decisionOutcome: closed || user.isCommitteeAdmin ? poll.decisionOutcome : null,
    };
  }

  async close(user: UserContext, pollId: string) {
    const poll = await this.prisma.poll.findUnique({ where: { id: pollId }, include: { options: { include: { _count: { select: { votes: true } } } } } });
    if (!poll) throw ApiError.notFound('Poll');
    const isCreator = poll.createdById === user.id;
    if (!isCreator && !(user.isCommitteeAdmin || user.isSuperAdmin)) throw ApiError.forbidden();

    let outcome: string | null = null;
    if (poll.type === 'COMMITTEE_DECISION') {
      const ranked = [...poll.options].sort((a, b) => b._count.votes - a._count.votes);
      outcome = ranked[0] ? ranked[0].text : null;
    }
    return this.prisma.poll.update({
      where: { id: pollId },
      data: { status: 'CLOSED', closedAt: new Date(), decisionOutcome: outcome },
    });
  }
}

function allowedParticipantCount(
  poll: { participations: { userId: string; householdId: string | null }[]; counting: 'PER_PERSON' | 'PER_HOUSEHOLD' },
  user: UserContext,
): number {
  if (user.isCommitteeAdmin || user.isSuperAdmin) {
    return poll.counting === 'PER_HOUSEHOLD'
      ? new Set(poll.participations.map((p) => p.householdId).filter(Boolean)).size
      : poll.participations.length;
  }
  if (poll.counting === 'PER_PERSON') return poll.participations.length;
  return new Set(poll.participations.map((p) => p.householdId).filter(Boolean)).size;
}
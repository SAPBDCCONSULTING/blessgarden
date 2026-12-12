'use client';

import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { Badge, Button, Card, EmptyState, MetricCard, PageHeader, SkeletonCard } from '@/components/ui';
import { RoleChip } from '@/components/role-chip';
import { toItems } from '@/lib/types';
import { fmtDate } from '@/lib/utils';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Clock3,
  FileText,
  Grid3x3,
  Megaphone,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';

type Announcement = { id: string; title: string; body: string; publishedAt?: string; isCritical?: boolean };
type Activity = { id: string; title: string; startsAt?: string };
type Complaint = { id: string; title: string; status?: string };

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isAdmin = !!(user && (user.isCommitteeAdmin || user.isSuperAdmin || user.isModerator));

  const announcements = useApi('/api/v1/announcements');
  const activities = useApi('/api/v1/activities?upcoming=true');
  const issues = useApi('/api/v1/complaints/mine');
  const community = useApi<{ name?: string }>('/api/v1/settings');
  const adminDashboard = useApi<any>('/api/v1/admin/dashboard', isAdmin);

  const annData = announcements.data as { critical?: Announcement[]; items?: Announcement[] } | undefined;
  const critical = annData?.critical ?? [];
  const latest = annData?.items ?? [];
  const upcoming = toItems<Activity>(activities.data);
  const mine = toItems<Complaint>(issues.data);
  const dash = adminDashboard.data;
  const isCommittee = !!(user?.isCommitteeAdmin || user?.isSuperAdmin);

  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const openIssues = mine.filter((c) => !/resolved|closed|cancelled/i.test(c.status ?? '')).length;
  const pipelineTotal = (dash?.community?.pendingApprovals ?? 0)
    + (dash?.issues?.overdue ?? 0)
    + (dash?.administration?.parkRequestsPending ?? 0)
    + (dash?.administration?.pendingReports ?? 0);
  const pipelineDone = Math.max(0, 6 - Math.min(6, pipelineTotal));
  const pipelinePct = Math.round((pipelineDone / 6) * 100);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-text-muted">{todayLabel}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-text sm:text-4xl">
            {t('home.welcome', { name: user?.fullName?.split(' ')[0] ?? '' })}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            {t('home.intro', { community: community.data?.name ?? 'Blessed Garden' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {user && <RoleChip user={user} />}
          <Button href="/community/new"><PlusCircle className="h-4 w-4" />Create</Button>
        </div>
      </section>

      {critical.length > 0 && (
        <section aria-label={t('home.critical')} className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-danger"><AlertTriangle className="h-4 w-4" />{t('home.critical')}</h2>
          {critical.map((a) => (
            <Card key={a.id} href={`/announcements/${a.id}`} interactive className="border-danger/30 bg-warn-soft/60">
              <div className="flex flex-wrap items-center gap-2">
                <Badge text="Critical" tone="critical" />
                <span className="font-semibold text-danger">{a.title}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-text-muted">{a.body}</p>
            </Card>
          ))}
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Announcements" value={latest.length} detail="Latest notices" href="/announcements" icon={<Megaphone className="h-5 w-5" />} />
        <Card tone="soft" href="/activities" interactive className="min-w-0 border-primary/15 bg-primary-soft/50">
          <p className="text-sm text-text-muted">Upcoming</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-text">{upcoming.length}</p>
          <p className="mt-1 text-xs text-text-faint">Activities on the calendar</p>
        </Card>
        <MetricCard label="My issues" value={mine.length} detail={openIssues ? `${openIssues} still open` : 'Nothing open'} href="/complaints/mine" icon={<AlertTriangle className="h-5 w-5" />} />
        <Card className="min-w-0 border-warning/20 bg-warn-soft/70" href="/assistant" interactive>
          <p className="text-sm text-text-muted">Ask assistant</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-text"><Sparkles className="inline h-8 w-8 text-primary" /></p>
          <p className="mt-1 text-xs text-text-faint">Answers from community docs</p>
        </Card>
      </section>

      {isAdmin && (
        <section>
          <Card className="overflow-hidden p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-text">{t('home.workspace')}</h2>
                <p className="text-sm text-text-muted">{t('home.attention')}</p>
              </div>
              <p className="text-xs font-medium text-text-faint">
                {pipelineTotal} items · Approve → Resolve → Publish → Moderate
              </p>
            </div>
            <div className="progress-bar mb-4">
              <span style={{ width: `${pipelinePct}%` }} />
            </div>
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <PipelineStat label="Approvals" value={dash?.community?.pendingApprovals ?? 0} />
              <PipelineStat label="Overdue" value={dash?.issues?.overdue ?? 0} />
              <PipelineStat label="Park" value={dash?.administration?.parkRequestsPending ?? 0} />
              <PipelineStat label="Reports" value={dash?.administration?.pendingReports ?? 0} />
            </div>
            {adminDashboard.isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {isCommittee && (
                  <>
                    <MetricCard label="Pending approvals" value={dash?.community?.pendingApprovals ?? 0} detail="New residents waiting" href="/admin/registrations" icon={<UserCheck className="h-5 w-5" />} />
                    <MetricCard label="Overdue issues" value={dash?.issues?.overdue ?? 0} detail="Past resolution target" href="/admin/complaints" icon={<Clock3 className="h-5 w-5" />} />
                    <MetricCard label="Park requests" value={dash?.administration?.parkRequestsPending ?? 0} detail="Awaiting a decision" href="/admin/park-requests" icon={<CalendarDays className="h-5 w-5" />} />
                    <MetricCard label="Scheduled notices" value={dash?.administration?.scheduledAnnouncements ?? 0} detail="Ready to publish" href="/admin/announcements" icon={<Megaphone className="h-5 w-5" />} />
                  </>
                )}
                <MetricCard label="Reports to review" value={dash?.administration?.pendingReports ?? 0} detail="Community reports" href="/admin/moderation" icon={<ShieldCheck className="h-5 w-5" />} />
                {isCommittee && (
                  <>
                    <MetricCard label="Leases ending soon" value={dash?.community?.leasesEndingSoon ?? 0} detail="Next 45 days" href="/admin/households" icon={<Users className="h-5 w-5" />} />
                    <MetricCard label="Active listings" value={dash?.community?.activeListings ?? 0} detail="On the board" href="/admin/board" icon={<Grid3x3 className="h-5 w-5" />} />
                    <MetricCard label="New posts this week" value={dash?.community?.newPosts ?? 0} detail="Community activity" href="/community" icon={<FileText className="h-5 w-5" />} />
                  </>
                )}
              </div>
            )}
            {dash?.superAdmin?.warning && (
              <Card className="mt-3 border-warning/30 bg-warn-soft">
                <p className="text-sm font-medium text-warning">Only one Super Admin is active. Add a second trusted account for continuity.</p>
              </Card>
            )}
            <div className="mt-4">
              <Button href="/admin" variant="secondary">Open admin workspace <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </Card>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold"><Megaphone className="h-5 w-5 text-primary" />{t('home.latest')}</h2>
            <Link href="/announcements" className="text-xs font-medium text-primary hover:underline">{t('home.seeAll')}</Link>
          </div>
          {announcements.isLoading ? <SkeletonCard lines={1} /> : latest.length === 0 ? (
            <EmptyState title={t('common.empty')} description="Official notices will appear here." />
          ) : latest.slice(0, 4).map((a) => (
            <Link key={a.id} href={`/announcements/${a.id}`} className="block rounded-2xl border border-transparent p-3 transition hover:border-primary/20 hover:bg-primary-soft/40">
              <p className="font-medium">{a.title}</p>
              <p className="mt-1 text-xs text-text-faint">{fmtDate(a.publishedAt ?? '')}</p>
            </Link>
          ))}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-5 w-5 text-primary" />{t('home.upcoming')}</h2>
            <Link href="/activities" className="text-xs font-medium text-primary hover:underline">{t('home.seeAll')}</Link>
          </div>
          {activities.isLoading ? <SkeletonCard lines={1} /> : upcoming.length === 0 ? (
            <EmptyState title={t('common.empty')} description="Upcoming activities will appear here." />
          ) : upcoming.slice(0, 4).map((a) => (
            <Link key={a.id} href={`/activities/${a.id}`} className="block rounded-2xl border border-transparent p-3 transition hover:border-primary/20 hover:bg-primary-soft/40">
              <p className="font-medium">{a.title}</p>
              <p className="mt-1 text-xs text-text-faint">{fmtDate(a.startsAt ?? '')}</p>
            </Link>
          ))}
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-lg font-bold">{t('home.quickActions')}</h2>
          <p className="mt-1 text-sm text-text-muted">Jump into the most common things residents do.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button href="/community/new"><PlusCircle className="h-4 w-4" />{t('home.createPost')}</Button>
            <Button href="/complaints/new" variant="secondary"><AlertTriangle className="h-4 w-4" />{t('home.reportIssue')}</Button>
            <Button href="/activities/new" variant="secondary"><CalendarDays className="h-4 w-4" />{t('home.suggestActivity')}</Button>
            <Button href="/assistant" variant="secondary"><Sparkles className="h-4 w-4" />{t('home.askAssistant')}</Button>
          </div>
        </Card>
        <Card className="space-y-3 p-5" tone="soft">
          <h2 className="text-lg font-bold">Shortcuts</h2>
          <p className="text-sm text-text-muted">Track issues, update your profile, or browse documents.</p>
          <div className="grid gap-2">
            <Link href="/complaints/mine" className="flex items-center justify-between rounded-2xl border border-border bg-surface px-3 py-3 text-sm font-medium hover:border-primary/30">
              <span className="inline-flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning" />{t('home.myIssues')}</span>
              <ArrowRight className="h-4 w-4 text-primary" />
            </Link>
            <Link href="/profile" className="flex items-center justify-between rounded-2xl border border-border bg-surface px-3 py-3 text-sm font-medium hover:border-primary/30">
              <span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-primary" />{t('home.myProfile')}</span>
              <ArrowRight className="h-4 w-4 text-primary" />
            </Link>
            <Link href="/documents" className="flex items-center justify-between rounded-2xl border border-border bg-surface px-3 py-3 text-sm font-medium hover:border-primary/30">
              <span className="inline-flex items-center gap-2"><FileText className="h-4 w-4 text-info" />{t('home.documents')}</span>
              <ArrowRight className="h-4 w-4 text-primary" />
            </Link>
          </div>
        </Card>
      </section>

      <section>
        <PageHeader title="Create something" description="Posts, issues, activities and board listings." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <ActionCard href="/community/new" icon={PlusCircle} label={t('home.createPost')} />
          <ActionCard href="/complaints/new" icon={AlertTriangle} label={t('home.reportIssue')} />
          <ActionCard href="/activities/new" icon={CalendarDays} label={t('home.suggestActivity')} />
          <ActionCard href="/board/new" icon={Grid3x3} label={t('home.newListing')} />
          <ActionCard href="/assistant" icon={Sparkles} label={t('home.askAssistant')} />
        </div>
      </section>
    </div>
  );
}

function PipelineStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-text-faint">{label}</p>
      <p className="text-xl font-bold text-text">{value}</p>
    </div>
  );
}

function ActionCard({ href, icon: Icon, label }: { href: string; icon: typeof PlusCircle; label: string }) {
  return (
    <Card href={href} interactive className="flex min-h-[96px] flex-col items-start justify-center gap-2 p-4">
      <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-primary text-white shadow-primary"><Icon className="h-5 w-5" /></span>
      <span className="text-sm font-medium">{label}</span>
    </Card>
  );
}

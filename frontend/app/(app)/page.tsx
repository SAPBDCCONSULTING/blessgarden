'use client';

import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { Badge, Card, EmptyState, MetricCard, PageHeader, SkeletonCard } from '@/components/ui';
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

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-hero p-6 text-on-primary shadow-lift sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-14 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 left-10 h-52 w-52 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-widest text-white/70">{community.data?.name || 'Blessed Garden'}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{t('home.welcome', { name: user?.fullName?.split(' ')[0] ?? '' })}</h1>
            <p className="mt-2 text-sm text-white/80">{t('home.intro', { community: community.data?.name ?? '' })}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/assistant" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white/15 px-4 text-sm font-medium backdrop-blur transition hover:bg-white/25">
                <Sparkles className="h-4 w-4" />{t('home.askAssistant')}
              </Link>
              {isAdmin && (
                <Link href="/admin" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-primary transition hover:bg-white/90">
                  <ShieldCheck className="h-4 w-4" />{t('home.openAdmin')}<ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 backdrop-blur">
            {user && <RoleChip user={user} tone="muted" />}
          </div>
        </div>
      </section>

      {critical.length > 0 && (
        <section aria-label={t('home.critical')} className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-danger"><AlertTriangle className="h-4 w-4" />{t('home.critical')}</h2>
          {critical.map((a) => (
            <Card key={a.id} href={`/announcements/${a.id}`} interactive className="border-danger/30 bg-gradient-to-r from-danger/10 to-transparent">
              <div className="flex flex-wrap items-center gap-2">
                <Badge text="Critical" tone="critical" />
                <span className="font-semibold text-danger">{a.title}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-text-muted">{a.body}</p>
            </Card>
          ))}
        </section>
      )}

      {isAdmin && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{t('home.workspace')}</h2>
              <p className="text-sm text-text-muted">{t('home.attention')}</p>
            </div>
            <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{t('common.viewAll')} <ArrowRight className="h-4 w-4" /></Link>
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
            <Card className="mt-3 border-warning/30 bg-warning/5">
              <p className="text-sm font-medium text-warning">Only one Super Admin is active. Add a second trusted account for continuity.</p>
            </Card>
          )}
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
            <Link key={a.id} href={`/announcements/${a.id}`} className="block rounded-lg border border-transparent p-3 transition hover:border-primary/20 hover:bg-gradient-soft">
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
            <Link key={a.id} href={`/activities/${a.id}`} className="block rounded-lg border border-transparent p-3 transition hover:border-primary/20 hover:bg-gradient-soft">
              <p className="font-medium">{a.title}</p>
              <p className="mt-1 text-xs text-text-faint">{fmtDate(a.startsAt ?? '')}</p>
            </Link>
          ))}
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card href="/complaints/mine" interactive tone="soft">
          <div className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-5 w-5 text-warning" />{t('home.myIssues')}</div>
          <p className="mt-2 text-sm text-text-muted">{mine.length === 0 ? 'You have not reported any issue yet.' : `${mine.length} issue${mine.length === 1 ? '' : 's'} reported`}</p>
          <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">Track them <ArrowRight className="h-4 w-4" /></p>
        </Card>
        <Card href="/profile" interactive tone="soft">
          <div className="flex items-center gap-2 font-semibold"><Users className="h-5 w-5 text-primary" />{t('home.myProfile')}</div>
          <p className="mt-2 text-sm text-text-muted">Privacy, language, photo and active devices.</p>
          <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">Manage <ArrowRight className="h-4 w-4" /></p>
        </Card>
        <Card href="/documents" interactive tone="soft">
          <div className="flex items-center gap-2 font-semibold"><FileText className="h-5 w-5 text-info" />{t('home.documents')}</div>
          <p className="mt-2 text-sm text-text-muted">Guidelines, minutes and community information.</p>
          <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">Browse <ArrowRight className="h-4 w-4" /></p>
        </Card>
      </section>

      <section>
        <PageHeader title={t('home.quickActions')} description="The most common things residents do in Blessed Garden." />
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

function ActionCard({ href, icon: Icon, label }: { href: string; icon: typeof PlusCircle; label: string }) {
  return (
    <Card href={href} interactive className="flex min-h-[96px] flex-col items-start justify-center gap-2 p-4">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft text-primary"><Icon className="h-5 w-5" /></span>
      <span className="text-sm font-medium">{label}</span>
    </Card>
  );
}

'use client';

import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { Card, Badge, Spinner } from '@/components/ui';
import { toItems } from '@/lib/types';
import { fmtDate } from '@/lib/utils';
import { PlusCircle, Megaphone, AlertTriangle, CalendarDays, Grid3x3, Sparkles } from 'lucide-react';

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const announcements = useApi('/api/v1/announcements');
  const activities = useApi('/api/v1/activities?upcoming=true');
  const issues = useApi('/api/v1/complaints/mine');
  const community = useApi('/api/v1/settings');

  const annData = announcements.data as { critical?: { id: string; title: string; body: string; isCritical: boolean }[]; items?: { id: string; title: string; publishedAt: string; isCritical: boolean }[] } | undefined;
  const critical = annData?.critical ?? [];
  const latest = annData?.items ?? [];
  const upcoming = toItems<{ id: string; title: string; startsAt: string }>(activities.data);

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h1 className="text-3xl font-semibold">{t('home.welcome', { name: user?.fullName?.split(' ')[0] ?? '' })}</h1>
        <p className="text-text-muted">{t('home.intro', { community: (community.data as { name?: string })?.name ?? '' })}</p>
      </section>

      {critical.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-danger">{t('home.critical')}</h2>
          {critical.map((a) => (
            <Card key={a.id} className="border-danger/40 bg-danger/5">
              <Link href={`/announcements/${a.id}`} className="font-semibold text-danger">{a.title}</Link>
              <p className="mt-1 text-sm text-text-muted">{a.body}</p>
            </Card>
          ))}
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="flex items-center gap-2 font-semibold"><Megaphone className="h-5 w-5" />{t('home.latest')}</h2>
          {announcements.isLoading ? <Spinner /> : latest.length === 0 ? <p className="text-sm text-text-muted">{t('common.empty')}</p> : latest.slice(0, 4).map((a) => (
            <Link key={a.id} href={`/announcements/${a.id}`} className="block rounded-lg p-2 hover:bg-surface-2">
              <p className="font-medium">{a.title}</p>
              <p className="text-xs text-text-faint">{fmtDate(a.publishedAt)}</p>
            </Link>
          ))}
        </Card>

        <Card className="space-y-2">
          <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="h-5 w-5" />{t('home.upcoming')}</h2>
          {activities.isLoading ? <Spinner /> : upcoming.length === 0 ? <p className="text-sm text-text-muted">{t('common.empty')}</p> : upcoming.map((a) => (
            <Link key={a.id} href={`/activities/${a.id}`} className="block rounded-lg p-2 hover:bg-surface-2">
              <p className="font-medium">{a.title}</p>
              <p className="text-xs text-text-faint">{fmtDate(a.startsAt)}</p>
            </Link>
          ))}
        </Card>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">{t('home.quickActions')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ActionCard href="/community/new" icon={PlusCircle} label={t('home.createPost')} />
          <ActionCard href="/complaints/new" icon={AlertTriangle} label={t('home.reportIssue')} />
          <ActionCard href="/activities" icon={CalendarDays} label={t('home.suggestActivity')} />
          <ActionCard href="/board" icon={Grid3x3} label={t('home.browseBoard')} />
          <ActionCard href="/assistant" icon={Sparkles} label={t('home.askAssistant')} />
        </div>
      </section>
    </div>
  );
}

function ActionCard({ href, icon: Icon, label }: { href: string; icon: typeof PlusCircle; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-default hover:border-primary">
      <Icon className="h-6 w-6 text-primary" />
      <span className="text-sm font-medium">{label}</span>
    </Link>
  );
}
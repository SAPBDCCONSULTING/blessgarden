'use client';

import { useTranslation } from 'react-i18next';
import { useApi } from '@/lib/hooks';
import { Card, Badge, PageHeader, Spinner, EmptyState } from '@/components/ui';
import { fmtDate } from '@/lib/utils';

interface AnnouncementItem { id: string; title: string; body: string; isCritical: boolean; unread: boolean; publishedAt?: string }

interface Data { critical: AnnouncementItem[]; items: AnnouncementItem[] }

export default function AnnouncementsPage() {
  const { t } = useTranslation();
  const { data, isLoading } = useApi<Data>('/api/v1/announcements');

  if (isLoading) return <Spinner />;
  const all = [...(data?.critical ?? []), ...(data?.items ?? [])];

  return (
    <div>
      <PageHeader title={t('announcements.title')} />
      {all.length === 0 ? <EmptyState title={t('common.empty')} /> : (
        <div className="space-y-3">
          {all.map((a) => (
            <Card key={a.id} href={`/announcements/${a.id}`} className={a.isCritical ? 'border-danger/40 bg-danger/5' : ''}>
              <div className="flex items-center gap-2">
                {a.isCritical && <Badge tone="critical" text={t('announcements.critical')} />}
                {a.unread && <span className="h-2 w-2 rounded-full bg-primary" />}
              </div>
              <h3 className="mt-1 font-semibold">{a.title}</h3>
              <p className="mt-1 line-clamp-3 text-sm text-text-muted">{a.body}</p>
              <p className="mt-2 text-xs text-text-faint">{fmtDate(a.publishedAt)}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
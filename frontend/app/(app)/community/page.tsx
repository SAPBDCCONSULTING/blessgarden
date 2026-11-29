'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useApi, useApiMutation } from '@/lib/hooks';
import { Card, Button, Input, PageHeader, StatusBadge, Textarea, Select, EmptyState, Spinner } from '@/components/ui';
import { toItems } from '@/lib/types';
import { fmtDate } from '@/lib/utils';
import { useAuth } from '@/lib/auth';

interface Post { id: string; title: string; body: string; createdAt: string; hasPoll: boolean; author: { fullName: string }; category?: { nameEn: string }; _count: { comments: number; reactions: number } }

export default function CommunityPage() {
  const { t } = useTranslation();
  const { data, isLoading } = useApi('/api/v1/posts');
  const items = toItems<Post>(data);
  return (
    <div>
      <PageHeader title={t('community.title')} action={<Button href="/community/new">{t('community.newPost')}</Button>} />
      {isLoading ? <Spinner /> : items.length === 0 ? <EmptyState title={t('common.empty')} /> : (
        <div className="space-y-3">
          {items.map((p) => (
            <Card key={p.id} href={`/community/${p.id}`}>
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <span>{p.author.fullName}</span>·<span>{fmtDate(p.createdAt)}</span>
                {p.category?.nameEn && <span className="text-text-faint">· {p.category.nameEn}</span>}
                {p.hasPoll && <span className="rounded bg-primary-soft px-1.5 py-0.5 text-primary">Poll</span>}
              </div>
              <h3 className="mt-1 font-semibold">{p.title}</h3>
              <p className="mt-1 line-clamp-3 text-sm text-text-muted">{p.body}</p>
              <div className="mt-2 text-xs text-text-faint">{p._count.comments} comments · {p._count.reactions} reactions</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
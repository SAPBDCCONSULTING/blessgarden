'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { api, post } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, Button, EmptyState, Spinner, Textarea, Badge } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';
import { toItems } from '@/lib/types';

interface PostDetail {
  id: string; title: string; body: string; myReactionKind: string | null; bookmarked: boolean;
  author: { fullName: string };
  poll?: { id: string; title: string; selection: string; deadline?: string; options: { id: string; text: string; _count?: { votes: number } }[] };
}

interface CommentItem { id: string; body: string; createdAt: string; author: { fullName: string }; replies: { body: string; author: { fullName: string } }[] }

export default function PostDetailPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useApi<PostDetail>(`/api/v1/posts/${id}`);
  const comments = useApi<CommentItem[]>(`/api/v1/posts/${id}/comments`);
  const [body, setBody] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: [`/api/v1/posts/${id}`] });
    await queryClient.invalidateQueries({ queryKey: [`/api/v1/posts/${id}/comments`] });
    if (data?.poll) await queryClient.invalidateQueries({ queryKey: [`/api/v1/polls/${data.poll.id}/results`] });
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : t('common.errorTitle')); }
    finally { setBusy(false); }
  };
  const commentItems = toItems<CommentItem>(comments.data);

  if (isLoading) return <Spinner />;
  if (!data) return <EmptyState title={t('common.empty')} />;

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-xs text-text-muted">{data.author.fullName} · {fmtDateTime((data as { createdAt?: string }).createdAt)}</p>
        <h1 className="text-2xl font-semibold">{data.title}</h1>
        <p className="mt-2 whitespace-pre-wrap">{data.body}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => void run(() => post(`/api/v1/posts/${id}/react`, { kind: 'like' }))}>
            {data.myReactionKind ? 'Unlike' : 'Like'}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void run(() => post(`/api/v1/posts/${id}/bookmark`))}>{data.bookmarked ? 'Saved' : t('community.bookmark')}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => { const reason = window.prompt('Why are you reporting this post?'); if (reason) void run(() => post('/api/v1/reports', { targetType:'POST', targetId:id, reason:'OTHER', note:reason })); }}>{t('community.report')}</Button>
        </div>
      </Card>

      {data.poll && (
        <Card>
          <h2 className="font-semibold">{data.poll.title}</h2>
          <div className="mt-2 space-y-2">
            {data.poll.options.map((o) => (
              <button key={o.id} type="button" aria-pressed={selected.includes(o.id)} onClick={() => setSelected((old) => data.poll?.selection === 'MULTIPLE' ? old.includes(o.id) ? old.filter((x) => x !== o.id) : [...old,o.id] : [o.id])} className={`flex min-h-11 w-full items-center justify-between rounded-lg border px-3 py-2 text-left hover:bg-surface-2 ${selected.includes(o.id) ? 'border-primary bg-primary-soft' : 'border-border'}`}>
                <span>{o.text}</span>
                <span>{selected.includes(o.id) && <Badge text="Selected" />}</span>
              </button>
            ))}
          </div>
          <Button className="mt-3" disabled={!selected.length || busy} loading={busy} onClick={() => void run(() => post(`/api/v1/polls/${data.poll!.id}/vote`, { optionIds:selected }))}>{t('community.vote')}</Button>
          {data.poll.deadline && <p className="mt-2 text-xs text-text-muted">Closes {fmtDateTime(data.poll.deadline)}</p>}
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">{t('community.comments')}</h2>
        <div className="mt-3 space-y-2">
          <Textarea value={body} onChange={setBody} placeholder={t('community.addComment')} rows={2} />
          <Button disabled={!body.trim() || busy} loading={busy} onClick={() => void run(async () => { await post(`/api/v1/posts/${id}/comments`, { body }); setBody(''); })}>{t('common.submit')}</Button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-4 space-y-3">
          {commentItems.map((c) => (
            <div key={c.id} className="border-l-2 border-border pl-3">
              <p className="text-xs text-text-muted">{c.author.fullName} · {fmtDateTime(c.createdAt)}</p>
              <p className="mt-0.5">{c.body}</p>
              {c.replies?.map((r, i) => (
                <div key={i} className="mt-2 border-l-2 border-border pl-3">
                  <p className="text-xs text-text-muted">{r.author.fullName}</p>
                  <p className="text-sm">{r.body}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
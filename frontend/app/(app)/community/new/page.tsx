'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useApi, useApiMutation } from '@/lib/hooks';
import { Button, Card, PageHeader, Input, Textarea, Select } from '@/components/ui';
import type { Category } from '@/lib/types';

export default function NewPostPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const cats = useApi<Category[]>('/api/v1/categories/post');
  const create = useApiMutation<{ id: string }, Record<string, unknown>>('/api/v1/posts');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [categoryKey, setCategoryKey] = useState('');
  const [pollTitle, setPollTitle] = useState('');
  const [options, setOptions] = useState(['', '']);

  const submit = async () => {
    const poll = pollTitle && options.some((o) => o.trim())
      ? { title: pollTitle, options: options.filter((o) => o.trim()) }
      : undefined;
    const post = await create.mutateAsync({ title, body, categoryKey, ...(poll ? { poll } : {}) });
    router.push(`/community/${post.id}`);
  };

  return (
    <div>
      <PageHeader title={t('community.newPost')} />
      <Card className="space-y-4">
        <Input label={t('community.postTitle')} value={title} onChange={setTitle} />
        <Select label={t('community.category')} value={categoryKey} onChange={setCategoryKey} options={(cats.data ?? []).map((c) => ({ value: c.key, label: c.nameEn }))} />
        <Textarea label={t('community.postBody')} value={body} onChange={setBody} rows={5} />

        <div className="rounded-lg bg-surface-2 p-3 space-y-3">
          <p className="text-sm font-semibold">{t('community.polls')}</p>
          <Input label="Poll question (optional)" value={pollTitle} onChange={setPollTitle} />
          {options.map((o, i) => (
            <Input key={i} label={`Option ${i + 1}`} value={o} onChange={(v) => setOptions((prev) => prev.map((p, j) => (j === i ? v : p)))} />
          ))}
          <Button variant="secondary" onClick={() => setOptions((p) => [...p, ''])}>+ Option</Button>
        </div>

        <Button onClick={submit} loading={create.isPending}>{t('common.submit')}</Button>
        {create.isError && <p className="text-sm text-danger">{(create.error as Error).message}</p>}
      </Card>
    </div>
  );
}
'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useApi } from '@/lib/hooks';
import { toItems } from '@/lib/types';
import { Badge, Button, Card, EmptyState, Input, PageHeader, SkeletonCard } from '@/components/ui';
import { Search } from 'lucide-react';

export default function SearchPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const result = useApi<any>(`/api/v1/search?q=${encodeURIComponent(submitted)}`, submitted.trim().length > 1);
  const items = toItems<any>(result.data);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q') ?? '';
    setQuery(initial);
    setSubmitted(initial);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = query.trim();
    setSubmitted(next);
    router.replace(next.length > 1 ? `/search?q=${encodeURIComponent(next)}` : '/search');
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('common.search')} description="Find announcements, posts, documents and people across the community." />
      <Card className="p-4">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input label={t('common.searchCommunity')} value={query} onChange={setQuery} placeholder="Announcements, posts, documents…" />
          </div>
          <Button type="submit" className="min-h-11"><Search className="h-4 w-4" />{t('common.search')}</Button>
        </form>
      </Card>

      {result.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2"><SkeletonCard /><SkeletonCard /></div>
      ) : result.error ? (
        <Card className="border-danger/30 bg-danger/5"><p role="alert" className="text-danger">{(result.error as Error).message}</p></Card>
      ) : !submitted.trim() ? (
        <EmptyState title="Enter at least two characters to search." description="Try a resident name, a notice title or a document keyword." icon={<Search className="h-5 w-5" />} />
      ) : items.length ? (
        <div className="space-y-3">
          <p className="text-sm text-text-muted">{items.length} result{items.length === 1 ? '' : 's'} for “{submitted}”</p>
          {items.map((item, index) => (
            <Card key={item.id ?? index} href={item.href ?? item.url} interactive>
              <Badge text={item.type ?? item.entityType ?? 'Result'} tone="muted" />
              <h2 className="mt-2 font-semibold">{item.title ?? item.name}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-text-muted">{item.excerpt ?? item.body ?? item.description ?? 'Open to view details.'}</p>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title={t('common.noResults')} description={`Nothing matched “${submitted}”. Try a different term.`} icon={<Search className="h-5 w-5" />} />
      )}
    </div>
  );
}

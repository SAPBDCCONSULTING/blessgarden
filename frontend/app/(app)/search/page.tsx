'use client';

import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '@/lib/hooks';
import { toItems } from '@/lib/types';
import { Card, EmptyState, Input, PageHeader, Spinner } from '@/components/ui';

export default function SearchPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const result = useApi<any>(`/api/v1/search?q=${encodeURIComponent(submitted)}`, submitted.trim().length > 1);
  const items = toItems<any>(result.data);
  return <div><PageHeader title={t('common.search')} /><form className="mb-4" onSubmit={(event: FormEvent) => { event.preventDefault(); setSubmitted(query); }}><Input label="Search community information" value={query} onChange={setQuery} placeholder="Announcements, posts, documents…" /><button className="sr-only" type="submit">Search</button></form>{result.isLoading ? <Spinner /> : result.error ? <Card><p role="alert" className="text-danger">{(result.error as Error).message}</p></Card> : submitted ? items.length ? <div className="space-y-3">{items.map((item,index)=><Card key={item.id??index} href={item.href ?? item.url}><p className="text-xs uppercase text-text-muted">{item.type ?? item.entityType}</p><h2 className="mt-1 font-semibold">{item.title ?? item.name}</h2><p className="mt-1 text-sm text-text-muted">{item.excerpt ?? item.body ?? item.description}</p></Card>)}</div> : <EmptyState title={t('common.noResults')} /> : <EmptyState title="Enter at least two characters to search." />}</div>;
}

'use client';

import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { toItems } from '@/lib/types';
import { Card, EmptyState, Input, PageHeader, Spinner } from '@/components/ui';
import { fmtDate } from '@/lib/utils';

type Row=Record<string,any>;
export function AiInsights(){
  const [days,setDays]=useState('30');const result=useApi<Row>(`/api/v1/admin/ai/insights?days=${days}`);const data=result.data;
  if(result.isLoading)return <Spinner/>;if(result.error)return <Card><p role="alert" className="text-danger">{(result.error as Error).message}</p></Card>;
  if(!data)return <EmptyState title="No insight data available."/>;
  const arrays=Object.entries(data).filter(([,v])=>Array.isArray(v)) as [string,Row[]][];
  const scalars=Object.entries(data).filter(([,v])=>typeof v==='string'||typeof v==='number'||typeof v==='boolean');
  return <div><PageHeader title="AI and community insights" description="Operational summaries to help administrators prioritize; insights do not take actions."/><Card className="mb-4 max-w-xs"><Input label="Analysis window (days)" type="number" value={days} onChange={(v)=>setDays(v)}/></Card>{scalars.length>0&&<div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{scalars.map(([key,value])=><Card key={key}><p className="text-xs capitalize text-text-muted">{key.replaceAll(/([A-Z])/g,' $1')}</p><p className="mt-1 text-xl font-semibold">{String(value)}</p></Card>)}</div>}<div className="grid gap-4 md:grid-cols-2">{arrays.map(([key,rows])=><Card key={key}><h2 className="mb-2 font-semibold capitalize">{key.replaceAll(/([A-Z])/g,' $1')}</h2>{rows.length?rows.slice(0,20).map((row,index)=><div key={row.id??index} className="border-t border-border py-2"><p className="font-medium">{row.title??row.category??row.location??row.name??row.status??`Item ${index+1}`}</p><p className="text-sm text-text-muted">{row.description??row.count??row.total??row.suggestion??''}</p>{row.createdAt&&<p className="text-xs text-text-faint">{fmtDate(row.createdAt)}</p>}</div>):<p className="text-sm text-text-muted">No items for this period.</p>}</Card>)}</div></div>;
}

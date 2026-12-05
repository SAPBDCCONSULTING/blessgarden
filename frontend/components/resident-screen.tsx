'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ApiError, api, fileUrl, post, upload } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { toItems } from '@/lib/types';
import { cn, fmtDate, fmtDateTime } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner, StatusBadge, Textarea } from '@/components/ui';
import { ParkRequestForm } from '@/components/park-request-form';
import { BellRing, CalendarDays, MapPin, MessageCircle, Sparkles, UploadCloud, X } from 'lucide-react';

type Row = Record<string, any>;
const LIST_TYPES = ['BUY','SELL','GIVE_AWAY','BORROW','LEND','LOOKING_FOR','HELP_NEEDED','HELP_OFFERED','SERVICE_RECOMMENDATION'];
const errorText = (error: unknown) => error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Something went wrong.';

function useRefresh() {
  const query = useQueryClient();
  return async (...paths: string[]) => { for (const path of paths) await query.invalidateQueries({ queryKey: [path] }); };
}

function Items({ items, render, grid = false, emptyTitle = 'Nothing here yet.', emptyDescription }: { items: Row[]; render: (item: Row) => React.ReactNode; grid?: boolean; emptyTitle?: string; emptyDescription?: string }) {
  if (!items.length) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  const cls = grid ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3';
  return <div className={cls}>{items.map((item, index) => <div key={item.id ?? item.key ?? index} className={grid ? 'min-w-0' : undefined}>{render(item)}</div>)}</div>;
}

function FileDropzone({ label, files, onChange }: { label: string; files: File[]; onChange: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-text-muted">{label}</span>
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onChange([...files, ...Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'))]); }}
        className={cn('flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 py-5 text-center text-sm transition', over ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-gradient-warm text-text-muted hover:border-primary/40')}
      >
        <UploadCloud className="h-6 w-6 text-primary" aria-hidden="true" />
        <span className="font-medium">Drop photos here or click to browse</span>
        <span className="text-xs text-text-faint">PNG, JPG or WEBP · multiple files allowed</span>
        <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => onChange([...files, ...Array.from(e.target.files ?? [])])} />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs">
              <span className="max-w-40 truncate">{file.name}</span>
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Remove ${file.name}`} className="rounded p-0.5 text-text-muted hover:text-danger"><X className="h-3 w-3" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ComplaintForm() {
  const router = useRouter(); const refresh = useRefresh();
  const cats = useApi<any[]>('/api/v1/categories/complaint');
  const places = useApi<any[]>('/api/v1/categories/complaint-location');
  const [title, setTitle] = useState(''); const [description, setDescription] = useState('');
  const [categoryKey, setCategory] = useState(''); const [locationKey, setLocation] = useState('');
  const [files,setFiles]=useState<File[]>([]); const [suggesting,setSuggesting]=useState(false);
  const [visibility, setVisibility] = useState('PRIVATE'); const [urgency, setUrgency] = useState('MEDIUM');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setError(''); try {
    const fileIds=[] as string[]; for(const file of files){const uploaded=await upload<Row>('/api/v1/files/images',file);fileIds.push(uploaded.id);}
    const item = await post<Row>('/api/v1/complaints', { title, description, categoryKey: categoryKey || undefined, locationKey: locationKey || undefined, visibility, urgency, fileIds });
    await refresh('/api/v1/complaints/mine'); router.push(`/complaints/${item.id}`);
  } catch (x) { setError(errorText(x)); } finally { setBusy(false); } };
  return <Card><form onSubmit={submit} className="space-y-4">
    <Input label="Title" value={title} onChange={setTitle} required />
    <Textarea label="Describe the issue" value={description} onChange={setDescription} rows={5} required />
    <Button variant="secondary" disabled={suggesting||!description.trim()} loading={suggesting} onClick={async()=>{setSuggesting(true);setError('');try{const result=await post<Row>('/api/v1/ai/complaints/classify',{notes:description});if(result.categoryKey)setCategory(result.categoryKey);if(result.urgency)setUrgency(result.urgency);if(result.fallback)setError('AI suggestions are unavailable right now.');}catch(x){setError(errorText(x));}finally{setSuggesting(false);}}}>Suggest category and urgency</Button>
    <Select label="Category" value={categoryKey} onChange={setCategory} options={toItems<any>(cats.data).map((x) => ({ value: x.key, label: x.nameEn }))} />
    <Select label="Location" value={locationKey} onChange={setLocation} options={toItems<any>(places.data).map((x) => ({ value: x.key, label: x.nameEn }))} />
    <Select label="Visibility" value={visibility} onChange={setVisibility} options={[{ value: 'PRIVATE', label: 'Private to committee' }, { value: 'COMMUNITY', label: 'Share as a community issue' }]} />
    <Select label="Urgency" value={urgency} onChange={setUrgency} options={['LOW','MEDIUM','HIGH'].map((x) => ({ value: x, label: x }))} />
    <FileDropzone label="Evidence photos (optional)" files={files} onChange={setFiles} />
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}<Button type="submit" loading={busy}>Submit complaint</Button>
  </form></Card>;
}

function SuggestionForm({ onDone }: { onDone?: () => void }) {
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [proposedFor, setProposedFor] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setError(''); try { await post('/api/v1/activities/suggest', { title, description, proposedFor: proposedFor || undefined }); onDone?.(); } catch (x) { setError(errorText(x)); } finally { setBusy(false); } };
  return <Card><form onSubmit={submit} className="space-y-3"><Input label="Activity idea" value={title} onChange={setTitle} required /><Textarea label="Tell us more" value={description} onChange={setDescription} /><Input label="Preferred date (optional)" type="date" value={proposedFor} onChange={setProposedFor} />{error && <p role="alert" className="text-sm text-danger">{error}</p>}<Button type="submit" loading={busy}>Send suggestion</Button></form></Card>;
}

function ListingForm() {
  const router = useRouter(); const refresh = useRefresh();
  const cats = useApi<any[]>('/api/v1/categories/listing');
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [type, setType] = useState('SELL');
  const [categoryKey, setCategory] = useState(''); const [price, setPrice] = useState(''); const [contactSharing, setSharing] = useState('HIDDEN');
  const [files,setFiles]=useState<File[]>([]); const [assisting,setAssisting]=useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setError(''); try { const fileIds=[] as string[];for(const file of files){const uploaded=await upload<Row>('/api/v1/files/images',file);fileIds.push(uploaded.id);}const item = await post<Row>('/api/v1/listings', { title, description, type, categoryKey: categoryKey || undefined, price: price ? Number(price) : undefined, contactSharing, fileIds }); await refresh('/api/v1/listings'); router.push(`/board/${item.id}`); } catch (x) { setError(errorText(x)); } finally { setBusy(false); } };
  return <Card><form onSubmit={submit} className="space-y-4"><Input label="Title" value={title} onChange={setTitle} required /><Select label="Type" value={type} onChange={setType} options={LIST_TYPES.map((x) => ({ value: x, label: x.replaceAll('_', ' ') }))} /><Select label="Category" value={categoryKey} onChange={setCategory} options={toItems<any>(cats.data).map((x) => ({ value: x.key, label: x.nameEn }))} /><Textarea label="Description" value={description} onChange={setDescription} required /><Button variant="secondary" disabled={assisting||!description.trim()} loading={assisting} onClick={async()=>{setAssisting(true);try{const result=await post<Row>('/api/v1/ai/listings/assist',{notes:description});if(result.title)setTitle(result.title);if(result.description)setDescription(result.description);if(result.type)setType(result.type);if(result.fallback)setError('AI suggestions are unavailable right now.');}catch(x){setError(errorText(x));}finally{setAssisting(false);}}}>Help me draft this listing</Button><Input label="Price (optional)" type="number" value={price} onChange={setPrice} /><Select label="Contact sharing" value={contactSharing} onChange={setSharing} options={[{ value: 'HIDDEN', label: 'Hidden until you approve a response' }, { value: 'APPROVED_RESPONDERS', label: 'Approved responders' }, { value: 'EVERYONE', label: 'Everyone' }]} /><FileDropzone label="Photos (optional)" files={files} onChange={setFiles} />{error && <p role="alert" className="text-sm text-danger">{error}</p>}<Button type="submit" loading={busy}>Publish listing</Button></form></Card>;
}

function AskAssistant() {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState<{ question: string; answer: Row }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const suggestions = ['How do I report a maintenance issue?', 'When is the next community activity?', 'Where can I find the society rules?'];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const asked = question.trim();
    if (!asked) return;
    setBusy(true); setError(''); setQuestion('');
    try {
      const answer = await post<Row>('/api/v1/ai/assistant/ask', { question: asked });
      setThread((old) => [...old, { question: asked, answer }]);
    } catch (x) { setError(errorText(x)); setQuestion(asked); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-4">
        <Card className="min-h-64">
          {thread.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-primary text-on-primary shadow-primary"><Sparkles className="h-7 w-7" /></span>
              <h2 className="mt-4 text-lg font-semibold">Ask Blessed Garden Assistant</h2>
              <p className="mt-1 max-w-sm text-sm text-text-muted">Get answers from community notices, documents and activities. Answers include their sources.</p>
            </div>
          ) : (
            <div className="space-y-4" aria-live="polite">
              {thread.map((turn, i) => (
                <div key={i} className="space-y-2">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-primary px-4 py-2.5 text-sm text-on-primary">{turn.question}</div>
                  <Card tone="soft" className="max-w-[92%] rounded-2xl rounded-bl-sm">
                    <p className="whitespace-pre-wrap text-sm">{turn.answer.answer ?? 'No answer available.'}</p>
                    {turn.answer.citations?.length > 0 && (
                      <div className="mt-3 border-t border-border pt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-text-faint">Sources</p>
                        {turn.answer.citations.map((c: any, j: number) => <p key={j} className="mt-1 text-xs text-text-muted">{typeof c === 'string' ? c : c.title ?? c.source ?? JSON.stringify(c)}</p>)}
                      </div>
                    )}
                  </Card>
                </div>
              ))}
              {busy && <div className="flex items-center gap-2 text-sm text-text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" />Thinking…</div>}
            </div>
          )}
        </Card>
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1"><Textarea label={t('assistant.placeholder')} value={question} onChange={setQuestion} rows={2} /></div>
            <Button type="submit" loading={busy} disabled={!question.trim()} className="min-h-11"><MessageCircle className="h-4 w-4" />{t('assistant.send')}</Button>
          </form>
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </Card>
      </div>
      <Card tone="soft" className="h-fit">
        <h2 className="font-semibold">Try asking</h2>
        <div className="mt-3 space-y-2">
          {suggestions.map((s) => <button key={s} onClick={() => setQuestion(s)} className="block w-full rounded-lg border border-border bg-surface p-3 text-left text-sm transition hover:border-primary/40 hover:bg-gradient-soft">{s}</button>)}
        </div>
        <p className="mt-4 text-xs text-text-faint">Answers are generated from verified community content only.</p>
      </Card>
    </div>
  );
}

function ProfileEditor() {
  const profile = useApi<Row>('/api/v1/users/me/profile'); const { refresh: refreshAuth } = useAuth();
  const requests = useApi<Row[]>('/api/v1/users/me/data-requests');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [photoBusy,setPhotoBusy]=useState(false);
  const data = profile.data;
  const [fullName, setName] = useState(''); const [email, setEmail] = useState(''); const [language, setLanguage] = useState('EN'); const [intro, setIntro] = useState(''); const [large, setLarge] = useState(false);
  const [privacy,setPrivacy]=useState<Row>({});
  useEffect(() => { if (data) { setName(data.fullName ?? ''); setEmail(data.email ?? ''); setLanguage(data.language ?? 'EN'); setIntro(data.intro ?? ''); setLarge(data.uiLargeText ?? false); setPrivacy(data.privacy ?? {}); } }, [data]);
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setError(''); try { await api('/api/v1/users/me', { method: 'PATCH', body: JSON.stringify({ fullName, email: email || null, language, intro, uiLargeText: large, privacy }) }); await profile.refetch(); await refreshAuth(); setMessage('Profile saved.'); } catch (x) { setError(errorText(x)); } finally { setBusy(false); } };
  const request = async (kind: 'EXPORT' | 'DELETE') => { setError(''); try { await post('/api/v1/users/me/data-request', { kind }); setMessage(`${kind === 'EXPORT' ? 'Data export' : 'Account deletion'} request submitted.`); await profile.refetch(); } catch (x) { setError(errorText(x)); } };
  if (profile.isLoading) return <Spinner />;
  if (!data) return <Card><p role="alert">{profile.error ? errorText(profile.error) : 'Profile unavailable.'}</p></Card>;
  const privacyFields: [string,string][]=[['phoneVisibility','Mobile number'],['emailVisibility','Email'],['photoVisibility','Profile photo'],['introVisibility','About me'],['houseVisibility','Household'],['designationVisibility','Designation']];
  return <div className="space-y-4"><Card><form onSubmit={save} className="space-y-4"><Input label="Full name" value={fullName} onChange={setName} required /><Input label="Email" type="email" value={email} onChange={setEmail} /><Select label="Language" value={language} onChange={setLanguage} options={[{ value: 'EN', label: 'English' }, { value: 'HI', label: 'हिन्दी' }]} /><Textarea label="About you" value={intro} onChange={setIntro} /><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={large} onChange={(e) => setLarge(e.target.checked)} />Use larger text</label><fieldset className="space-y-2"><legend className="font-semibold">Directory privacy</legend>{privacyFields.map(([key,label])=><Select key={key} label={label} value={privacy[key] ?? 'HIDDEN'} onChange={(value)=>setPrivacy((old)=>({...old,[key]:value}))} options={[{value:'EVERYONE',label:'All residents'},{value:'ADMINS_ONLY',label:'Admins only'},{value:'HIDDEN',label:'Only me'}]}/>) }<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={privacy.showInDirectory !== false} onChange={(e)=>setPrivacy((old)=>({...old,showInDirectory:e.target.checked}))}/>Show me in resident directory</label></fieldset><Button type="submit" loading={busy}>Save profile</Button>{message && <p role="status" className="text-sm text-success">{message}</p>}{error && <p role="alert" className="text-sm text-danger">{error}</p>}</form></Card>
    <Card><h2 className="font-semibold">Profile photo</h2>{data.photoFileId&&<img className="my-3 h-20 w-20 rounded-full object-cover" src={fileUrl(data.photoFileId)} alt="Your profile"/>}<div className="flex flex-wrap gap-2"><label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-primary px-4 text-sm font-medium text-on-primary">{photoBusy?'Uploading…':'Upload photo'}<input className="sr-only" type="file" accept="image/*" disabled={photoBusy} onChange={async(e)=>{const file=e.target.files?.[0];if(!file)return;setPhotoBusy(true);setError('');try{await upload('/api/v1/users/me/photo',file);await profile.refetch();}catch(x){setError(errorText(x));}finally{setPhotoBusy(false);e.target.value='';}}}/></label>{data.photoFileId&&<Button variant="danger" onClick={async()=>{try{await api('/api/v1/users/me/photo',{method:'DELETE'});await profile.refetch();}catch(x){setError(errorText(x));}}}>Remove photo</Button>}</div></Card>
    <Card><h2 className="font-semibold">Privacy and data</h2><p className="mt-1 text-sm text-text-muted">Request an export or ask an administrator to review account deletion.</p><div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void request('EXPORT')}>Request my data</Button><Button variant="danger" onClick={() => void request('DELETE')}>Request account deletion</Button></div>{toItems<Row>(requests.data).length>0&&<div className="mt-4"><h3 className="font-medium">Your requests</h3>{toItems<Row>(requests.data).map((r)=><p key={r.id} className="border-t border-border py-2 text-sm">{r.kind} · {r.status} · {fmtDate(r.createdAt)}</p>)}</div>}</Card>
    <SessionsCard /></div>;
}

function SessionsCard() {
  const sessions = useApi<Row[]>('/api/v1/auth/sessions'); const query = useQueryClient(); const [error, setError] = useState('');
  return <Card><h2 className="font-semibold">Active sessions</h2>{sessions.isLoading ? <Spinner /> : <Items items={toItems<Row>(sessions.data)} render={(s) => <div className="flex items-center justify-between gap-3 border-t border-border py-3"><div><p>{s.userAgent ?? 'This device'}</p><p className="text-xs text-text-muted">{fmtDateTime(s.createdAt)}</p></div><Button variant="danger" onClick={async () => { try { await api(`/api/v1/auth/sessions/${s.id}`, { method: 'DELETE' }); await query.invalidateQueries({ queryKey: ['/api/v1/auth/sessions'] }); } catch (e) { setError(errorText(e)); } }}>Revoke</Button></div>} />}{error && <p role="alert" className="text-sm text-danger">{error}</p>}</Card>;
}

function DetailActions({ kind, item }: { kind: string; item: Row }) {
  const refresh = useRefresh(); const [text, setText] = useState(''); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const act = async (url: string, payload?: unknown) => { setBusy(true); setError(''); try { await post(url, payload); setMessage('Saved.'); await refresh(`/api/v1/${kind}/${item.id}`, `/api/v1/${kind}/mine`, `/api/v1/${kind}/shared`); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } };
  if (kind === 'complaints') return <div className="space-y-3"><Card><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Updates</h2><span className="text-xs text-text-faint">Newest first</span></div><ol className="mt-4 space-y-4 border-l-2 border-primary/20 pl-5">{(item.updates ?? []).map((u: Row) => <li key={u.id} className="relative"><span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-primary bg-surface" aria-hidden="true" /><p className="text-xs text-text-muted">{u.author?.fullName ?? u.type} · {fmtDateTime(u.createdAt)}</p><p className="mt-1 text-sm">{u.body}</p></li>)}</ol>{(item.updates ?? []).length === 0 && <p className="mt-3 text-sm text-text-muted">No updates yet. The committee will post progress here.</p>}<div className="mt-5 space-y-2 border-t border-border pt-4"><Textarea label="Add an update" value={text} onChange={setText} rows={3} /><div className="flex flex-wrap gap-2"><Button loading={busy} disabled={!text.trim()} onClick={() => void act(`/api/v1/complaints/${item.id}/comments`, { body: text })}>Post update</Button><Button variant="secondary" disabled={busy} onClick={() => void act(`/api/v1/complaints/${item.id}/follow`)}>Follow / unfollow</Button></div></div></Card>{error && <p role="alert" className="text-sm text-danger">{error}</p>}{message && <p role="status" className="text-sm text-success">{message}</p>}</div>;
  if (kind === 'activities') return <Card><p className="text-sm text-text-muted">{item.goingCount ?? 0} attending</p><div className="mt-3 flex flex-wrap gap-2"><Button loading={busy} onClick={() => void act(`/api/v1/activities/${item.id}/rsvp`, { going: item.myStatus !== 'GOING' })}>{item.myStatus === 'GOING' ? 'Cancel RSVP' : 'I’m going'}</Button>{(item.slotSignups ?? item.volunteerSlots ?? []).map((slot: Row) => <Button key={slot.id} variant="secondary" disabled={busy} onClick={() => void act(`/api/v1/activities/${item.id}/volunteer`, { slotId: item.myVolunteerSlotId === slot.id ? null : slot.id })}>{item.myVolunteerSlotId === slot.id ? 'Leave' : 'Volunteer'} · {slot.title} ({slot.taken ?? slot.volunteers?.length ?? 0}/{slot.capacity})</Button>)}</div>{error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}</Card>;
  if (kind === 'listings') return <Card><div className="flex flex-wrap gap-2"><Button loading={busy} variant="secondary" onClick={() => void act(`/api/v1/listings/${item.id}/save`)}>{item.saved ? 'Remove saved listing' : 'Save listing'}</Button><Button variant="secondary" onClick={async () => { const body = window.prompt('Write a response to the listing:'); if (body) await act(`/api/v1/listings/${item.id}/respond`, { body }); }}>Respond</Button>{item.owner?.phone && <a className="inline-flex min-h-11 items-center rounded-lg border border-border px-4" href={`tel:${item.owner.phone}`}>Call resident</a>}</div>{(item.responses ?? []).map((r: Row) => <p className="mt-3 border-t border-border pt-3" key={r.id}>{r.body}</p>)}{error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}</Card>;
  return null;
}

export function ResidentScreen() {
  const pathname = usePathname(); const router = useRouter(); const { t } = useTranslation(); const refresh = useRefresh();
  const parts = pathname.split('/').filter(Boolean); const section = parts[0] ?? ''; const child = parts[1] ?? '';
  const [term, setTerm] = useState(''); const [error, setError] = useState('');
  const detail = child && !['new','shared','mine','saved','preferences','contacts','emergency','park','suggestions'].includes(child) ? child : '';
  const endpoint = section === 'announcements' ? (detail ? `/api/v1/announcements/${detail}` : '/api/v1/announcements')
    : section === 'complaints' ? (detail ? `/api/v1/complaints/${detail}` : child === 'shared' ? '/api/v1/complaints/shared' : '/api/v1/complaints/mine')
    : section === 'activities' ? (detail ? `/api/v1/activities/${detail}` : child === 'mine' ? '/api/v1/activities/mine' : child === 'park' ? '/api/v1/activities/park/my' : child === 'suggestions' ? '/api/v1/activities/suggestions/mine' : '/api/v1/activities?upcoming=true')
    : section === 'board' ? (detail ? `/api/v1/listings/${detail}` : child === 'mine' || child === 'saved' ? `/api/v1/listings/${child}` : '/api/v1/listings')
    : section === 'directory' ? (child === 'contacts' ? `/api/v1/directory/contacts${term && term !== 'suggest' ? `?q=${encodeURIComponent(term)}` : ''}` : child === 'emergency' ? '/api/v1/directory/emergency' : '/api/v1/directory/residents')
    : section === 'documents' ? (detail ? `/api/v1/documents/${detail}` : '/api/v1/documents')
    : section === 'notifications' ? child === 'preferences' ? '/api/v1/notifications/preferences' : '/api/v1/notifications'
    : '';
  const enabled = !!endpoint && !['assistant','profile'].includes(section) && !(section === 'complaints' && child === 'new') && !(section === 'activities' && child === 'new') && !(section === 'board' && child === 'new');
  const query = useApi<any>(endpoint || '/api/v1/settings', enabled);
  const items = useMemo(() => {
    if (section === 'announcements' && !detail && query.data) return [...toItems<Row>(query.data.critical), ...toItems<Row>(query.data.items)];
    return toItems<Row>(query.data);
  }, [query.data, section, detail]);
  if (section === 'assistant') return <><PageHeader title={t('assistant.title')} /><AskAssistant /></>;
  if (section === 'profile') return <><PageHeader title={t('profile.title')} /><ProfileEditor /></>;
  if (section === 'complaints' && child === 'new') return <><PageHeader title={t('complaints.new')} /><ComplaintForm /></>;
  if (section === 'activities' && child === 'new') return <><PageHeader title={t('activities.suggest')} /><SuggestionForm /></>;
  if (section === 'activities' && child === 'park') return <><PageHeader title={t('activities.parkRequest')} /><ParkRequestForm onDone={()=>void query.refetch()}/>{items.length>0&&<div className="mt-4"><h2 className="mb-2 font-semibold">Your requests</h2><Items items={items} render={(x)=><Card><div className="flex justify-between gap-2"><p className="font-medium">{x.purpose}</p><StatusBadge status={x.status}/></div><p className="mt-1 text-sm text-text-muted">{fmtDate(x.date)} · {x.startTime}–{x.endTime}</p></Card>}/></div>}</>;
  if (section === 'board' && child === 'new') return <><PageHeader title={t('board.new')} /><ListingForm /></>;

  if (section === 'notifications' && child === 'preferences') return <><PageHeader title={t('notifications.preferences')} description={t('notifications.prefsTitle')} />{query.isLoading ? <Spinner /> : <PreferenceSettings items={items} />}</>;

  if (query.isLoading) return <><PageHeader title={t(`${section}.title`, { defaultValue: section })} /><Spinner label={t('common.loading')} /></>;
  if (query.error) return <><PageHeader title={t(`${section}.title`, { defaultValue: section })} /><Card><p role="alert" className="text-danger">{errorText(query.error)}</p><Button variant="secondary" className="mt-3" onClick={() => void query.refetch()}>{t('common.retry')}</Button></Card></>;

  if (detail && ['complaints','activities','board','announcements','documents'].includes(section)) {
    const item = query.data as Row; if (!item) return <EmptyState title={t('common.empty')} />;
    return <div className="space-y-4"><PageHeader title={item.title ?? item.name ?? 'Details'} description={item.category?.nameEn} /><Card><div className="flex flex-wrap items-center gap-2">{item.status && <StatusBadge status={item.status} />}{item.isCritical && <Badge tone="critical" text={t('announcements.critical')} />}</div><p className="mt-3 whitespace-pre-wrap">{item.description ?? item.body}</p><p className="mt-3 text-xs text-text-muted">{fmtDateTime(item.startsAt ?? item.publishedAt ?? item.createdAt)}</p>{item.location && <p className="mt-2">{item.location}</p>}{item.read === false && <Button className="mt-4 mr-2" onClick={async () => { await post(`/api/v1/announcements/${item.id}/read`); await query.refetch(); }}>Mark as read</Button>}{item.requiresAcknowledgement && !item.acknowledged && <Button className="mt-4" onClick={async () => { await post(`/api/v1/announcements/${item.id}/acknowledge`); await query.refetch(); }}>Acknowledge</Button>}{item.fileId && <a className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-border px-4" href={fileUrl(item.fileId)} target="_blank" rel="noreferrer">Download file</a>}</Card>
      {section === 'complaints' && <DetailActions kind="complaints" item={item} />}{section === 'activities' && <DetailActions kind="activities" item={item} />}{section === 'board' && <DetailActions kind="listings" item={item} />}
      {section === 'documents' && Array.isArray(item.versions) && <Card><h2 className="font-semibold">Version history</h2>{item.versions.map((v: Row) => <a className="block border-t border-border py-3" href={fileUrl(v.fileId)} key={v.id}>Version {v.version} · {fmtDate(v.createdAt)} · Download</a>)}</Card>}
    </div>;
  }

  if (section === 'directory') return (
    <div className="space-y-4">
      <PageHeader title={t('directory.title')} description="Find residents, trusted contacts and emergency numbers." action={child === 'contacts' ? <Button onClick={() => setTerm('suggest')}>Suggest a contact</Button> : undefined} />
      <div className="flex flex-wrap gap-2">
        <Button variant={!child ? 'primary' : 'secondary'} href="/directory">Residents</Button>
        <Button variant={child === 'contacts' ? 'primary' : 'secondary'} href="/directory/contacts">Useful contacts</Button>
        <Button variant={child === 'emergency' ? 'primary' : 'secondary'} href="/directory/emergency">Emergency numbers</Button>
      </div>
      {child === 'contacts' && <Input label="Search contacts" value={term === 'suggest' ? '' : term} onChange={setTerm} placeholder="Name, category or service" />}
      {child === 'contacts' && term === 'suggest' && <ContactSuggestion onDone={() => { setTerm(''); void query.refetch(); }} />}
      <Items items={items} grid emptyTitle={t('common.empty')} emptyDescription="Try another search term." render={(x) => (
        <Card interactive className="h-full">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-soft font-semibold text-primary">{(x.fullName ?? x.name ?? x.label ?? '?').charAt(0)}</span>
            <div className="min-w-0">
              <h2 className="font-semibold">{x.fullName ?? x.name ?? x.label}</h2>
              <p className="text-sm text-text-muted">{x.houseLabel ?? x.category ?? x.description}</p>
            </div>
          </div>
          {x.trustLabel && <div className="mt-3"><Badge text={String(x.trustLabel).replaceAll('_', ' ')} tone="success" /></div>}
          {x.phone && <a className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-primary" href={`tel:${x.phone}`}>{x.phone}</a>}
          {x.email && <a className="block break-all text-sm text-text-muted" href={`mailto:${x.email}`}>{x.email}</a>}
          {x.intro && <p className="mt-2 line-clamp-3 text-sm">{x.intro}</p>}
        </Card>
      )} />
    </div>
  );

  if (section === 'notifications') return (
    <div className="space-y-4">
      <PageHeader title={t('notifications.title')} description="Important updates from your community." action={<Button variant="secondary" href="/notifications/preferences">{t('notifications.preferences')}</Button>} />
      <PushMini />
      <Items items={items} emptyTitle="You're all caught up." emptyDescription="New notifications will appear here." render={(n) => (
        <Card className={cn(!n.readAt && 'border-primary/30 bg-gradient-soft')}>
          <div className="flex items-start gap-3">
            <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg', n.readAt ? 'bg-surface-2 text-text-muted' : 'bg-primary-soft text-primary')}><BellRing className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{n.title}</h2>{!n.readAt && <Badge text="New" />}</div>
              <p className="mt-1 text-sm text-text-muted">{n.body}</p>
              <p className="mt-2 text-xs text-text-faint">{fmtDateTime(n.createdAt)}</p>
            </div>
            {!n.readAt && <Button variant="ghost" onClick={async () => { await post('/api/v1/notifications/read', { ids: [n.id] }); await query.refetch(); }}>Mark read</Button>}
          </div>
        </Card>
      )} />
    </div>
  );

  if (section === 'complaints') return (
    <div className="space-y-4">
      <PageHeader title={t('complaints.title')} description="Track the issues you reported or follow community issues." action={<Button href="/complaints/new">{t('complaints.new')}</Button>} />
      <div className="flex flex-wrap gap-2">
        <Button variant={child !== 'shared' ? 'primary' : 'secondary'} href="/complaints">My complaints</Button>
        <Button variant={child === 'shared' ? 'primary' : 'secondary'} href="/complaints/shared">Community issues</Button>
      </div>
      <Items items={items} grid emptyTitle="No issues to show." emptyDescription="Report an issue or browse shared community issues." render={(x) => (
        <Card href={`/complaints/${x.id}`} interactive className="h-full">
          <div className="flex items-start justify-between gap-2"><h2 className="font-semibold">{x.title}</h2><StatusBadge status={x.status} /></div>
          <p className="mt-2 text-sm text-text-muted">{x.category?.nameEn} · {x.location?.nameEn} · {fmtDate(x.createdAt)}</p>
          <p className="mt-2 line-clamp-2 text-sm">{x.description}</p>
          <p className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">View updates <MessageCircle className="h-4 w-4" /></p>
        </Card>
      )} />
    </div>
  );

  if (section === 'activities') return (
    <div className="space-y-4">
      <PageHeader title={t('activities.title')} description="Upcoming events, your suggestions and park bookings." action={<Button href="/activities/new">{t('activities.suggest')}</Button>} />
      <div className="flex flex-wrap gap-2">
        <Button variant={!child ? 'primary' : 'secondary'} href="/activities">Upcoming events</Button>
        <Button variant={child === 'mine' ? 'primary' : 'secondary'} href="/activities/mine">My RSVPs</Button>
        <Button variant={child === 'suggestions' ? 'primary' : 'secondary'} href="/activities/suggestions">My suggestions</Button>
        <Button variant={child === 'park' ? 'primary' : 'secondary'} href="/activities/park">Park request</Button>
      </div>
      <Items items={items} grid emptyTitle="Nothing scheduled yet." emptyDescription="New activities and suggestions will appear here." render={(x) => (
        <Card href={x.id ? `/activities/${x.id}` : undefined} interactive className="h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><CalendarDays className="h-5 w-5" /></span>
            {x.status && <StatusBadge status={x.status} />}
          </div>
          <h2 className="mt-3 font-semibold">{x.title ?? x.purpose}</h2>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-text-muted"><CalendarDays className="h-4 w-4" />{fmtDateTime(x.startsAt ?? x.date)}</p>
          {(x.location || x.startTime) && <p className="mt-1 flex items-center gap-1.5 text-sm text-text-muted"><MapPin className="h-4 w-4" />{x.location ?? [x.startTime, x.endTime].filter(Boolean).join('–')}</p>}
          <p className="mt-2 line-clamp-3 text-sm">{x.description}</p>
        </Card>
      )} />
    </div>
  );

  if (section === 'board') return (
    <div className="space-y-4">
      <PageHeader title={t('board.title')} description="Buy, sell, borrow and share with neighbours." action={<Button href="/board/new">{t('board.new')}</Button>} />
      <div className="flex flex-wrap gap-2">
        <Button variant={!child ? 'primary' : 'secondary'} href="/board">All listings</Button>
        <Button variant={child === 'mine' ? 'primary' : 'secondary'} href="/board/mine">My listings</Button>
        <Button variant={child === 'saved' ? 'primary' : 'secondary'} href="/board/saved">Saved</Button>
      </div>
      <Items items={items.map((x) => x.listing ?? x)} grid emptyTitle="No listings yet." emptyDescription="Be the first to post something on the community board." render={(x) => (
        <Card href={`/board/${x.id}`} interactive className="h-full">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold">{x.title}</h2>
            <Badge text={String(x.type).replaceAll('_', ' ')} />
          </div>
          <p className="mt-1 text-sm text-text-muted">{x.owner?.fullName} · {fmtDate(x.createdAt)}</p>
          <p className="mt-2 line-clamp-3 text-sm">{x.description}</p>
          {x.price != null && <p className="mt-3 text-lg font-semibold text-primary">₹{x.price}</p>}
        </Card>
      )} />
    </div>
  );

  if (section === 'documents') return (
    <div className="space-y-4">
      <PageHeader title={t('documents.title')} description="Society rules, minutes and official documents." />
      <Items items={items} grid emptyTitle="No documents published." render={(x) => (
        <Card href={`/documents/${x.id}`} interactive className="h-full">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-info/10 text-info"><UploadCloud className="h-5 w-5" /></span>
          <h2 className="mt-3 font-semibold">{x.title}</h2>
          <p className="mt-1 text-sm text-text-muted">{x.category?.nameEn} · {fmtDate(x.publishedAt ?? x.createdAt)}</p>
          <p className="mt-2 line-clamp-3 text-sm">{x.description}</p>
        </Card>
      )} />
    </div>
  );

  if (section === 'announcements') return (
    <div className="space-y-4">
      <PageHeader title={t('announcements.title')} description="Official notices from the committee." />
      <Items items={items} grid emptyTitle="No announcements yet." render={(x) => (
        <Card href={`/announcements/${x.id}`} interactive className={cn('h-full', x.isCritical && 'border-danger/40 bg-gradient-to-br from-danger/5 to-transparent')}>
          <div className="flex flex-wrap items-center gap-2">
            {x.isCritical && <Badge tone="critical" text={t('announcements.critical')} />}
            {x.unread && <Badge text="Unread" tone="info" />}
          </div>
          <h2 className="mt-2 font-semibold">{x.title}</h2>
          <p className="mt-1 line-clamp-3 text-sm text-text-muted">{x.body}</p>
          <p className="mt-3 text-xs text-text-faint">{fmtDate(x.publishedAt)}</p>
        </Card>
      )} />
    </div>
  );

  return <><PageHeader title={section || 'Blessed Garden'} /><Card><p>{error || 'This section is not available.'}</p></Card></>;
}

function ContactSuggestion({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(''); const [category, setCategory] = useState(''); const [phone, setPhone] = useState(''); const [notes, setNotes] = useState(''); const [error, setError] = useState('');
  return <Card className="mt-3"><form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setError(''); try { await post('/api/v1/directory/contacts/suggest', { name, category, phone, notes }); onDone(); } catch (x) { setError(errorText(x)); } }}><h2 className="font-semibold">Suggest a useful contact</h2><Input label="Name" value={name} onChange={setName} required /><Input label="Category" value={category} onChange={setCategory} required /><Input label="Phone" value={phone} onChange={setPhone} required /><Textarea label="Notes" value={notes} onChange={setNotes} />{error && <p role="alert" className="text-danger">{error}</p>}<Button type="submit">Submit suggestion</Button></form></Card>;
}

function PushMini() {
  const [message, setMessage] = useState('');
  return <Card className="mb-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">Push notifications</p><p className="text-sm text-text-muted">Enable updates on this device.</p></div><Button variant="secondary" onClick={async () => { try { if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Push is not supported.'); const sw = await navigator.serviceWorker.ready; const existing = await sw.pushManager.getSubscription(); if (existing) { await post('/api/v1/notifications/push/unsubscribe', { endpoint: existing.endpoint, keys: existing.toJSON().keys ?? {} }); await existing.unsubscribe(); setMessage('Push disabled.'); return; } if (await Notification.requestPermission() !== 'granted') throw new Error('Permission not granted.'); const key = await api<any>('/api/v1/notifications/push/vapid'); if (!key.enabled || !key.publicKey) throw new Error('Push is not configured.'); const binary = atob(key.publicKey.replace(/-/g,'+').replace(/_/g,'/')); const appKey = Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer as ArrayBuffer; const sub = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey }); const keys = sub.toJSON().keys; if (!keys?.auth || !keys.p256dh) throw new Error('Unable to register device.'); await post('/api/v1/notifications/push/subscribe', { endpoint: sub.endpoint, keys }); setMessage('Push enabled.'); } catch (e) { setMessage(errorText(e)); } }}>{message ? 'Change setting' : 'Enable push'}</Button></div>{message && <p role="status" className="mt-2 text-sm text-text-muted">{message}</p>}</Card>;
}

function PreferenceSettings({ items }: { items: Row[] }) {
  const query = useQueryClient(); const [error,setError]=useState(''); const [saving,setSaving]=useState('');
  return <div className="space-y-3">{items.map((item)=><Card key={item.typeKey}><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">{item.nameEn ?? item.typeKey}</h2><p className="text-sm text-text-muted">{item.nameHi}</p></div>{item.isCritical&&<Badge tone="critical" text="Always on"/>}</div><div className="mt-3 flex flex-wrap gap-5">{(['push','sms','email'] as const).map((channel)=><label key={channel} className="flex min-h-11 items-center gap-2 capitalize"><input type="checkbox" checked={!!item[channel]} disabled={item.isCritical || saving===item.typeKey} onChange={async()=>{setSaving(item.typeKey);setError('');try{await api(`/api/v1/notifications/preferences/${encodeURIComponent(item.typeKey)}`,{method:'PATCH',body:JSON.stringify({...item,[channel]:!item[channel]})});await query.invalidateQueries({queryKey:['/api/v1/notifications/preferences']});}catch(e){setError(errorText(e));}finally{setSaving('');}}}/>{channel}</label>)}</div></Card>)}{error&&<p role="alert" className="text-danger">{error}</p>}</div>;
}

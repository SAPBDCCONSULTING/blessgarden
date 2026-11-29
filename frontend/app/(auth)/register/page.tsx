'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ApiError, post } from '@/lib/api';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { LanguagePicker, LanguageSync } from '@/lib/i18n';

function RegisterForm() {
  const { t }=useTranslation(); const params=useSearchParams(); const router=useRouter(); const token=params.get('token')??'';
  const [fullName,setName]=useState(''); const [email,setEmail]=useState(''); const [houseNumber,setHouse]=useState(''); const [floor,setFloor]=useState(''); const [relationship,setRelationship]=useState('OWNER'); const [notes,setNotes]=useState(''); const [inviteCode,setInvite]=useState('');
  const [consents,setConsents]=useState({privacy:false,guidelines:false,aiNotice:false,adult:false}); const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{await post('/api/v1/register',{registrationToken:token,fullName,email:email||undefined,houseNumber,floor:floor||undefined,relationship,notes:notes||undefined,inviteCode:inviteCode||undefined,consents});router.replace('/login?registered=1');}catch(x){setError(x instanceof ApiError?x.message:x instanceof Error?x.message:t('common.errorTitle'));}finally{setBusy(false);}};
  if(!token)return <Card><p role="alert">Your registration session has expired. Please request a new OTP.</p><Button className="mt-3" href="/login">Return to sign in</Button></Card>;
  return <div className="flex min-h-screen items-center justify-center bg-bg p-4"><LanguageSync/><Card className="w-full max-w-xl"><LanguagePicker/><h1 className="text-2xl font-semibold">Join your community</h1><p className="mt-1 text-sm text-text-muted">Your request will be reviewed by the community administrators.</p><form className="mt-5 space-y-4" onSubmit={submit}><Input label="Full name" value={fullName} onChange={setName} required/><Input label="Email (optional)" type="email" value={email} onChange={setEmail}/><div className="grid gap-3 sm:grid-cols-2"><Input label="House number" value={houseNumber} onChange={setHouse} required/><Input label="Floor (optional)" value={floor} onChange={setFloor}/></div><Select label="Relationship to household" value={relationship} onChange={setRelationship} options={[{value:'OWNER',label:'Owner'},{value:'TENANT',label:'Tenant'},{value:'OTHER',label:'Other'}]}/><Input label="Invite code (if required)" value={inviteCode} onChange={setInvite}/><Textarea label="Notes for the committee (optional)" value={notes} onChange={setNotes}/><fieldset className="space-y-2"><legend className="font-semibold">Required confirmations</legend>{([['privacy','I have read the privacy notice.'],['guidelines','I agree to the community guidelines.'],['aiNotice','I understand that selected features may use AI processing.'],['adult','I confirm that I am an adult.']] as const).map(([key,label])=><label key={key} className="flex min-h-11 items-start gap-2 text-sm"><input className="mt-1" type="checkbox" required checked={consents[key]} onChange={(e)=>setConsents((old)=>({...old,[key]:e.target.checked}))}/><span>{label}</span></label>)}</fieldset>{error&&<p role="alert" className="text-sm text-danger">{error}</p>}<Button type="submit" loading={busy} disabled={!Object.values(consents).every(Boolean)}>Submit registration</Button></form></Card></div>;
}

export default function RegisterPage(){return <Suspense fallback={<div className="p-8">Loading…</div>}><RegisterForm/></Suspense>;}

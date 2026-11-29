'use client';

import { FormEvent, useState } from 'react';
import { post } from '@/lib/api';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';

export function ParkRequestForm({ onDone }: { onDone?: () => void }) {
  const [date,setDate]=useState(''); const [startTime,setStart]=useState(''); const [endTime,setEnd]=useState(''); const [purpose,setPurpose]=useState(''); const [expectedGuests,setGuests]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [saved,setSaved]=useState(false);
  return <Card><form className="space-y-3" onSubmit={async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError('');setSaved(false);try{await post('/api/v1/activities/park/request',{date,startTime,endTime,purpose,expectedGuests:expectedGuests?Number(expectedGuests):undefined});setSaved(true);setPurpose('');onDone?.();}catch(x){setError(x instanceof Error?x.message:'Could not submit request.');}finally{setBusy(false);}}}><h2 className="font-semibold">Reserve the community park</h2><Input label="Date" type="date" value={date} onChange={setDate} required/><Input label="Start time" type="time" value={startTime} onChange={setStart} required/><Input label="End time" type="time" value={endTime} onChange={setEnd} required/><Textarea label="Purpose" value={purpose} onChange={setPurpose} required/><Input label="Expected guests" type="number" value={expectedGuests} onChange={setGuests}/>{error&&<p role="alert" className="text-sm text-danger">{error}</p>}{saved&&<p role="status" className="text-sm text-success">Request submitted for approval.</p>}<Button type="submit" loading={busy}>Submit request</Button></form></Card>;
}

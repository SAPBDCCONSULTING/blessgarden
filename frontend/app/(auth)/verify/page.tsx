'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Input } from '@/components/ui';
import { LanguagePicker, LanguageSync } from '@/lib/i18n';

type Outcome =
  | { status: 'authenticated'; user: unknown }
  | { status: 'registration'; registrationToken: string }
  | { status: 'pending' | 'rejected' | 'inactive' };

function VerifyInner() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useAuth();
  const phone = params.get('phone') ?? '';
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api<Outcome>('/api/v1/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code }),
      });
      if (result.status === 'authenticated') {
        await refresh();
        router.push('/');
        router.refresh();
        return;
      }
      if (result.status === 'registration') {
        router.push(`/register?token=${encodeURIComponent(result.registrationToken)}`);
        return;
      }
      if (result.status === 'pending') setError(t('auth.pending'));
      else if (result.status === 'rejected') setError(t('auth.rejected'));
      else if (result.status === 'inactive') setError(t('auth.inactive'));
      else setError(t('common.errorTitle'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.errorTitle'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(47,107,255,0.22),transparent_42%),radial-gradient(circle_at_80%_10%,rgba(168,85,247,0.16),transparent_40%),radial-gradient(circle_at_70%_80%,rgba(34,211,238,0.14),transparent_45%)]"
      />
      <LanguageSync />
      <div className="relative w-full max-w-md space-y-4">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight">{t('auth.otpLabel')}</h1>
          <p className="text-text-muted">{t('auth.otpHint', { phone })}</p>
          <LanguagePicker />
        </div>
        <Card className="shadow-lift">
          <Input label={t('auth.otpLabel')} value={code} onChange={setCode} placeholder="123456" inputMode="numeric" />
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          <Button className="mt-3 w-full" onClick={submit} loading={busy}>{t('auth.verify')}</Button>
        </Card>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyInner />
    </Suspense>
  );
}
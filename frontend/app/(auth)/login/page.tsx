'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, Input } from '@/components/ui';
import { LanguagePicker, LanguageSync } from '@/lib/i18n';

interface Persona { seedKey: string; fullName: string; roles: string[]; house: string | null; language: string }

export default function LoginPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { refresh } = useAuth();
  const [phone, setPhone] = useState('');
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadPersonas = async () => {
    try {
      const list = await api<Persona[]>('/api/v1/auth/dev/quick-login');
      setPersonas(list);
    } catch {
      setPersonas([]);
    }
  };

  const sendOtp = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/api/v1/auth/otp/request', { method: 'POST', body: JSON.stringify({ phone }) });
      router.push(`/verify?phone=${encodeURIComponent(phone)}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.errorTitle'));
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (seedKey: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ status?: string }>('/api/v1/auth/dev/quick-login', { method: 'POST', body: JSON.stringify({ seedKey }) });
      if (result.status !== 'authenticated' || !(await refresh())) {
        throw new Error(t('common.errorTitle'));
      }
      router.push('/');
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.errorTitle'));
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
      <div className="relative w-full max-w-md space-y-5">
        <div className="text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-primary text-2xl font-bold text-on-primary shadow-primary">B</span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-text">{t('auth.title')}</h1>
          <p className="mt-1 text-sm text-text-muted">{t('auth.subtitle')}</p>
          <div className="mt-3"><LanguagePicker /></div>
        </div>

        <Card className="p-5 shadow-lift">
          <Input label={t('auth.phoneLabel')} value={phone} onChange={setPhone} placeholder={t('auth.phoneHint')} type="tel" inputMode="tel" />
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
          <Button className="mt-4 w-full" onClick={sendOtp} loading={busy}>{t('auth.sendOtp')}</Button>
        </Card>

        <>
          <div className="text-center">
            <button onClick={loadPersonas} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
              {t('auth.quickLogin')}
            </button>
            <p className="mt-1 text-xs text-text-faint">{t('auth.demoOnly')}</p>
          </div>
          {personas.length > 0 && (
            <Card className="p-2">
              <div className="grid grid-cols-1 gap-1">
                {personas.map((p) => (
                  <button
                    key={p.seedKey}
                    onClick={() => quickLogin(p.seedKey)}
                    disabled={busy}
                    className="flex min-h-11 items-center justify-between rounded-2xl px-3 py-2 text-left transition hover:bg-primary-soft/60 disabled:opacity-50"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-text">{p.fullName}</span>
                      <span className="block text-xs text-text-muted">{p.roles.join(', ')}{p.house ? ` · ${p.house}` : ''}</span>
                    </span>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </>
      </div>
    </div>
  );
}

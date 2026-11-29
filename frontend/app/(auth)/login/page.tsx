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
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <LanguageSync />
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-primary text-2xl font-bold text-on-primary">B</span>
          <h1 className="mt-3 text-2xl font-semibold">{t('auth.title')}</h1>
          <p className="text-text-muted">{t('auth.subtitle')}</p>
          <LanguagePicker />
        </div>

        <Card>
          <Input label={t('auth.phoneLabel')} value={phone} onChange={setPhone} placeholder={t('auth.phoneHint')} type="tel" />
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          <Button className="mt-3 w-full" onClick={sendOtp} loading={busy}>{t('auth.sendOtp')}</Button>
        </Card>

        <div className="text-center">
          <button onClick={loadPersonas} className="text-sm text-text-muted underline">
            {t('auth.quickLogin')}
          </button>
        </div>
        {personas.length > 0 && (
          <Card>
            <div className="grid grid-cols-1 gap-1">
              {personas.map((p) => (
                <button
                  key={p.seedKey}
                  onClick={() => quickLogin(p.seedKey)}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-surface-2"
                >
                  <span>
                    <span className="block text-sm font-medium">{p.fullName}</span>
                    <span className="block text-xs text-text-muted">{p.roles.join(', ')}{p.house ? ` · ${p.house}` : ''}</span>
                  </span>
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
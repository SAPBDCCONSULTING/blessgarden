'use client';

import i18n from 'i18next';
import { useEffect } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { useAuth } from './auth';
import en from '@/locales/en.json';
import hi from '@/locales/hi.json';

if (!i18n.isInitialized) {
  i18n.init({
    resources: { en: { translation: en }, hi: { translation: hi } },
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}

/** Keeps the i18n language in sync with the signed-in user's preference. */
export function LanguageSync() {
  const { user } = useAuth();
  useEffect(() => {
    const saved = window.localStorage.getItem('blockcircle-language');
    const language = user?.language?.toLowerCase() ?? saved;
    if (language === 'en' || language === 'hi') void i18n.changeLanguage(language);
  }, [user?.language]);
  return null;
}

export function LanguagePicker() {
  const { i18n: activeI18n } = useTranslation();
  const setLanguage = (language: 'en' | 'hi') => {
    window.localStorage.setItem('blockcircle-language', language);
    void activeI18n.changeLanguage(language);
  };
  const en = activeI18n.language.startsWith('en');
  const hi = activeI18n.language.startsWith('hi');
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-border bg-white/70 p-1 text-sm backdrop-blur" aria-label="Language">
      <button
        type="button"
        aria-pressed={en}
        className={`min-h-9 rounded-full px-3 font-semibold transition ${en ? 'bg-gradient-primary text-white shadow-primary' : 'text-text-muted hover:text-text'}`}
        onClick={() => setLanguage('en')}
      >
        English
      </button>
      <button
        type="button"
        aria-pressed={hi}
        className={`min-h-9 rounded-full px-3 font-semibold transition ${hi ? 'bg-gradient-primary text-white shadow-primary' : 'text-text-muted hover:text-text'}`}
        onClick={() => setLanguage('hi')}
      >
        हिन्दी
      </button>
    </div>
  );
}

export default i18n;
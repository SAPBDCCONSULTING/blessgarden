'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Bell, Home, Users, Megaphone, AlertTriangle, CalendarDays, Grid3x3, BookOpen, FolderOpen, Sparkles, LogOut, Menu, X, Search } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { LanguageSync } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';

const NAV = [
  { key: 'home', href: '/', icon: Home },
  { key: 'community', href: '/community', icon: Users },
  { key: 'announcements', href: '/announcements', icon: Megaphone },
  { key: 'complaints', href: '/complaints', icon: AlertTriangle },
  { key: 'activities', href: '/activities', icon: CalendarDays },
  { key: 'board', href: '/board', icon: Grid3x3 },
  { key: 'directory', href: '/directory', icon: BookOpen },
  { key: 'documents', href: '/documents', icon: FolderOpen },
  { key: 'assistant', href: '/assistant', icon: Sparkles },
  { key: 'search', href: '/search', icon: Search },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LanguageSync />
        <p className="text-text-muted">{t('common.loading')}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen md:flex">
      <LanguageSync />
      <aside className="sticky top-0 hidden h-screen w-60 flex-col border-r border-border bg-surface md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-on-primary font-bold">B</span>
          <span className="font-semibold">BlockCircle</span>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map(({ key, href, icon: Icon }) => (
            <Link
              key={key}
              href={href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-muted hover:bg-surface-2 hover:text-text',
                pathname === href && 'bg-primary-soft text-primary font-medium',
              )}
            >
              <Icon className="h-5 w-5" />
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <Link href="/notifications" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-muted hover:bg-surface-2">
            <Bell className="h-5 w-5" />{t('nav.notifications')}
          </Link>
          {(user.isCommitteeAdmin || user.isSuperAdmin || user.isModerator) && <Link href="/admin" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-muted hover:bg-surface-2">{t('nav.admin')}</Link>}
          <Link href="/profile" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-text-muted hover:bg-surface-2">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{user.fullName[0]}</span>
            {t('nav.profile')}
          </Link>
        </div>
      </aside>

      <div className="flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface px-4 py-3 md:hidden">
          <div className="flex items-center gap-2 font-semibold">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-sm text-on-primary">B</span>
            BlockCircle
          </div>
          <button onClick={() => setMenuOpen(true)} className="rounded p-1" aria-label="Menu">
            <Menu className="h-6 w-6" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-3xl px-4 py-6 pb-24 md:max-w-4xl md:px-8 md:pb-10">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.slice(0, 5).map(({ key, href, icon: Icon }) => (
          <Link key={key} href={href} className={cn('flex flex-col items-center gap-0.5 p-2 text-[10px] text-text-muted', pathname === href && 'text-primary')}>
            <Icon className="h-5 w-5" />{t(`nav.${key}`)}
          </Link>
        ))}
        <Link href="/assistant" className={cn('flex flex-col items-center gap-0.5 p-2 text-[10px] text-text-muted', pathname === '/assistant' && 'text-primary')}>
          <Sparkles className="h-5 w-5" />{t('nav.assistant')}
        </Link>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMenuOpen(false)}>
          <div className="h-full w-72 bg-surface p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <span className="font-semibold">{user.fullName}</span>
              <button onClick={() => setMenuOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-1">
              {[...NAV, { key: 'notifications', href: '/notifications', icon: Bell }, { key: 'profile', href: '/profile', icon: LogOut }].map(({ key, href, icon: Icon }) => (
                <Link key={key} href={href} onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-text-muted hover:bg-surface-2">
                  <Icon className="h-5 w-5" />{t(`nav.${key}`)}
                </Link>
              ))}
              {(user.isCommitteeAdmin || user.isSuperAdmin || user.isModerator) && <Link href="/admin" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-text-muted hover:bg-surface-2">{t('nav.admin')}</Link>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
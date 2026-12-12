'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  FolderOpen,
  Grid3x3,
  Home,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Search,
  Settings2,
  Sparkles,
  User,
  Users,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { LanguageSync } from '@/lib/i18n';
import { useApi } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';
import { RoleChip, roleLabel } from '@/components/role-chip';
import type { Me } from '@/lib/types';

type NavItem = { key: string; href: string; icon: typeof Home };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Your block',
    items: [
      { key: 'home', href: '/', icon: Home },
      { key: 'community', href: '/community', icon: Users },
      { key: 'announcements', href: '/announcements', icon: Megaphone },
    ],
  },
  {
    label: 'Get things done',
    items: [
      { key: 'complaints', href: '/complaints', icon: AlertTriangle },
      { key: 'activities', href: '/activities', icon: CalendarDays },
      { key: 'board', href: '/board', icon: Grid3x3 },
    ],
  },
  {
    label: 'Useful information',
    items: [
      { key: 'directory', href: '/directory', icon: BookOpen },
      { key: 'documents', href: '/documents', icon: FolderOpen },
      { key: 'assistant', href: '/assistant', icon: Sparkles },
      { key: 'search', href: '/search', icon: Search },
    ],
  },
];

const CREATE_ITEMS = [
  { label: 'New post', href: '/community/new', icon: Users },
  { label: 'Report an issue', href: '/complaints/new', icon: AlertTriangle },
  { label: 'Suggest an activity', href: '/activities/new', icon: CalendarDays },
  { label: 'New listing', href: '/board/new', icon: Grid3x3 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [term, setTerm] = useState('');
  const unread = useApi<{ unread: number }>('/api/v1/notifications/unread-count');
  const unreadCount = unread.data?.unread ?? 0;
  const isAdmin = !!(user && (user.isCommitteeAdmin || user.isSuperAdmin || user.isModerator));

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    setMenuOpen(false);
    setCreateOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-warm">
        <LanguageSync />
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 animate-pulse place-items-center rounded-2xl bg-gradient-primary text-2xl font-bold text-on-primary shadow-primary">B</div>
          <p className="text-sm text-text-muted">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  const navLink = (item: NavItem, onClick?: () => void, dark = false) => {
    const active = isActive(item.href);
    return (
      <Link
        key={item.key}
        href={item.href}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2.5 rounded-full px-3 py-2.5 text-sm font-semibold transition',
          dark
            ? active
              ? 'bg-white text-navy shadow-[0_8px_20px_-12px_rgba(255,255,255,0.55)]'
              : 'text-white/70 hover:bg-white/8 hover:text-white'
            : active
              ? 'bg-white text-navy shadow-md'
              : 'text-text-muted hover:bg-white/60 hover:text-text',
        )}
      >
        <span
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-full transition',
            active ? 'bg-gradient-primary text-white' : dark ? 'bg-white/8 text-white/70' : 'bg-primary-soft text-primary',
          )}
        >
          <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        {t(`nav.${item.key}`)}
      </Link>
    );
  };

  return (
    <div className="min-h-screen md:flex">
      <LanguageSync />
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col self-start bg-navy px-3 py-5 text-white shadow-[12px_0_40px_-24px_rgba(15,23,42,0.55)] md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-primary text-sm font-bold text-white shadow-primary">B</span>
          <div>
            <p className="text-lg font-bold tracking-tight text-white">Blessed Garden</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Our block · Together</p>
          </div>
        </Link>

        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto" aria-label="Main">
          <div className="space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">{group.label}</p>
                <div className="rounded-full bg-white/5 p-1.5 backdrop-blur-sm">
                  <div className="flex flex-col gap-1">{group.items.map((item) => navLink(item, undefined, true))}</div>
                </div>
              </div>
            ))}
          </div>
        </nav>

        <div className="mt-auto shrink-0 space-y-2 pt-4">
          <Link
            href="/notifications"
            className={cn(
              'flex items-center gap-2.5 rounded-full px-3 py-2.5 text-sm font-semibold transition',
              isActive('/notifications') ? 'bg-white text-navy' : 'text-white/70 hover:bg-white/8 hover:text-white',
            )}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {t('nav.notifications')}
            {unreadCount > 0 && <span className="ml-auto rounded-full bg-danger px-2 py-0.5 text-[10px] font-medium text-white">{unreadCount}</span>}
          </Link>
          {isAdmin && (
            <Link
              href="/admin"
              className={cn(
                'flex items-center gap-2.5 rounded-full px-3 py-2.5 text-sm font-semibold transition',
                pathname.startsWith('/admin') ? 'bg-white text-navy' : 'text-white/70 hover:bg-white/8 hover:text-white',
              )}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              {t('nav.admin')}
            </Link>
          )}
          <AccountCard user={user} onLogout={() => void logout()} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border/70 bg-white/72 backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 md:px-8">
            <button onClick={() => setMenuOpen(true)} className="rounded-xl p-2 text-text-muted hover:bg-surface-2 md:hidden" aria-label="Open menu">
              <Menu className="h-6 w-6" />
            </button>
            <Link href="/" className="flex items-center gap-2 font-semibold md:hidden">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-primary text-sm text-on-primary">B</span>
              Blessed Garden
            </Link>
            <form
              className="ml-2 hidden max-w-md flex-1 md:block"
              onSubmit={(e) => {
                e.preventDefault();
                if (term.trim()) router.push(`/search?q=${encodeURIComponent(term.trim())}`);
              }}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-faint" aria-hidden="true" />
                <input
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Search announcements, posts, documents…"
                  aria-label={t('common.searchCommunity')}
                  className="min-h-[44px] w-full rounded-2xl border border-border bg-white/80 pl-9 pr-3 text-sm shadow-inner transition-colors placeholder:text-text-faint hover:border-primary/30 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>
            </form>

            <div className="ml-auto flex items-center gap-1.5 md:gap-2">
              <Link href="/search" className="rounded-xl p-2 text-text-muted hover:bg-surface-2 md:hidden" aria-label="Search">
                <Search className="h-5 w-5" />
              </Link>
              <Link href="/notifications" className="relative rounded-xl p-2 text-text-muted hover:bg-surface-2" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}>
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-medium text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
              </Link>
              <div className="relative">
                <button
                  onClick={() => setCreateOpen((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-gradient-primary px-3.5 py-2 text-sm font-semibold text-on-primary shadow-primary transition hover:brightness-105"
                  aria-expanded={createOpen}
                  aria-haspopup="menu"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Create</span>
                </button>
                {createOpen && (
                  <div role="menu" className="absolute right-0 top-12 z-40 w-56 rounded-2xl border border-border bg-surface p-2 shadow-lift">
                    {CREATE_ITEMS.map((item) => (
                      <Link key={item.href} href={item.href} role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-text hover:bg-surface-2">
                        <item.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <div className="hidden lg:block"><RoleChip user={user} /></div>
              <div className="relative">
                <button
                  onClick={() => setProfileOpen((v) => !v)}
                  className="flex min-h-[44px] items-center gap-1 rounded-full pl-1 pr-1 text-sm text-text-muted hover:bg-surface-2"
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-primary text-sm font-semibold text-on-primary">{user.fullName[0]}</span>
                  <ChevronDown className="hidden h-4 w-4 md:block" aria-hidden="true" />
                </button>
                {profileOpen && (
                  <div role="menu" className="absolute right-0 top-12 z-40 w-60 rounded-2xl border border-border bg-surface p-2 shadow-lift">
                    <div className="border-b border-border px-3 py-2">
                      <p className="truncate text-sm font-medium">{user.fullName}</p>
                      <div className="mt-1"><RoleChip user={user} /></div>
                    </div>
                    <Link href="/profile" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-surface-2"><User className="h-4 w-4 text-primary" />{t('nav.profile')}</Link>
                    <Link href="/notifications/preferences" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-surface-2"><Bell className="h-4 w-4 text-primary" />Notification settings</Link>
                    {isAdmin && <Link href="/admin" role="menuitem" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-surface-2"><Settings2 className="h-4 w-4 text-primary" />{t('nav.admin')}</Link>}
                    <button onClick={() => void logout()} role="menuitem" className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-danger hover:bg-danger/5"><LogOut className="h-4 w-4" />Log out</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="app-main mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 md:px-8 md:pb-12">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main navigation">
        {NAV_GROUPS.flatMap((g) => g.items)
          .filter((item) => ['home', 'community', 'complaints', 'activities', 'assistant'].includes(item.key))
          .map((item) => (
            <Link key={item.key} href={item.href} className={cn('flex min-w-[3.5rem] flex-col items-center gap-0.5 p-2 text-[10px]', isActive(item.href) ? 'font-semibold text-primary' : 'text-text-muted')}>
              <item.icon className="h-5 w-5" aria-hidden="true" />
              {t(`nav.${item.key}`)}
            </Link>
          ))}
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-navy/50 md:hidden" onClick={() => setMenuOpen(false)} role="presentation">
          <div className="flex h-full w-72 flex-col overflow-y-auto bg-navy p-4 text-white shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-primary font-bold text-on-primary">B</span>
                <div>
                  <p className="truncate text-sm font-semibold">{user.fullName}</p>
                  <p className="text-[11px] text-white/50">{roleLabel(user)}</p>
                </div>
              </div>
              <button onClick={() => setMenuOpen(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10" aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">{group.label}</p>
                  <div className="rounded-3xl bg-white/5 p-1.5">
                    <div className="space-y-1">{group.items.map((item) => navLink(item, () => setMenuOpen(false), true))}</div>
                  </div>
                </div>
              ))}
              <div className="space-y-1 border-t border-white/10 pt-3">
                {navLink({ key: 'notifications', href: '/notifications', icon: Bell }, () => setMenuOpen(false), true)}
                {navLink({ key: 'profile', href: '/profile', icon: User }, () => setMenuOpen(false), true)}
                {isAdmin && navLink({ key: 'admin', href: '/admin', icon: Settings2 }, () => setMenuOpen(false), true)}
                <button onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-sm font-semibold text-danger hover:bg-white/8"><LogOut className="h-5 w-5" />Log out</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AccountCard({ user, onLogout }: { user: Me; onLogout: () => void }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/8 p-3 backdrop-blur-md">
      <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">Signed in as</p>
      <div className="mt-2 flex items-center gap-2.5">
        <span className="relative shrink-0">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-primary text-sm font-semibold text-white">{user.fullName.slice(0, 2).toUpperCase()}</span>
          <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-navy bg-success" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white" title={user.fullName}>{user.fullName}</p>
          <p className="truncate text-[11px] text-white/50" title={user.phone || user.email || undefined}>{user.phone || user.email || roleLabel(user)}</p>
        </div>
      </div>
      <div className="mt-2 px-0.5"><RoleChip user={user} tone="muted" /></div>
      <div className="mt-3 flex gap-2">
        <Link href="/profile" className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15">
          <User className="h-3.5 w-3.5" />Profile
        </Link>
        <button onClick={onLogout} className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-primary px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110">
          <LogOut className="h-3.5 w-3.5" />Sign out
        </button>
      </div>
    </div>
  );
}

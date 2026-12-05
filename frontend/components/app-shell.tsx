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
import { RoleChip } from '@/components/role-chip';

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
          <div className="mx-auto mb-4 grid h-12 w-12 animate-pulse place-items-center rounded-xl bg-gradient-primary text-2xl font-bold text-on-primary shadow-primary">B</div>
          <p className="text-sm text-text-muted">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  const navLink = (item: NavItem, onClick?: () => void) => (
    <Link
      key={item.key}
      href={item.href}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
        isActive(item.href) ? 'bg-gradient-primary font-medium text-on-primary shadow-primary' : 'text-text-muted hover:bg-surface-2 hover:text-text',
      )}
    >
      <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      {t(`nav.${item.key}`)}
    </Link>
  );

  return (
    <div className="min-h-screen bg-bg md:flex">
      <LanguageSync />
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/70 bg-surface md:flex">
        <Link href="/" className="flex items-center gap-3 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-lg font-bold text-on-primary shadow-primary">B</span>
          <span className="font-semibold tracking-tight">Blessed Garden</span>
        </Link>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-faint">{group.label}</p>
              <div className="space-y-1">{group.items.map((item) => navLink(item))}</div>
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <Link href="/notifications" className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm', isActive('/notifications') ? 'bg-primary-soft font-medium text-primary' : 'text-text-muted hover:bg-surface-2')}>
            <Bell className="h-5 w-5" aria-hidden="true" />
            {t('nav.notifications')}
            {unreadCount > 0 && <span className="ml-auto rounded-full bg-danger px-2 py-0.5 text-[10px] font-medium text-white">{unreadCount}</span>}
          </Link>
          {isAdmin && (
            <Link href="/admin" className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm', pathname.startsWith('/admin') ? 'bg-primary-soft font-medium text-primary' : 'text-text-muted hover:bg-surface-2')}>
              <Settings2 className="h-5 w-5" aria-hidden="true" />
              {t('nav.admin')}
            </Link>
          )}
          <Link href="/profile" className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm', isActive('/profile') ? 'bg-primary-soft font-medium text-primary' : 'text-text-muted hover:bg-surface-2')}>
            <User className="h-5 w-5" aria-hidden="true" />
            {t('nav.profile')}
          </Link>
          <div className="px-3 pt-2">
            <RoleChip user={user} />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border/70 bg-surface/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 md:px-8">
            <button onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-text-muted hover:bg-surface-2 md:hidden" aria-label="Open menu">
              <Menu className="h-6 w-6" />
            </button>
            <Link href="/" className="flex items-center gap-2 font-semibold md:hidden">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-primary text-sm text-on-primary">B</span>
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
                  className="min-h-[44px] w-full rounded-lg border border-border bg-surface-2/60 pl-9 pr-3 text-sm shadow-inner transition-colors placeholder:text-text-faint hover:border-primary/30 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>
            </form>

            <div className="ml-auto flex items-center gap-1.5 md:gap-2">
              <Link href="/search" className="rounded-lg p-2 text-text-muted hover:bg-surface-2 md:hidden" aria-label="Search">
                <Search className="h-5 w-5" />
              </Link>
              <Link href="/notifications" className="relative rounded-lg p-2 text-text-muted hover:bg-surface-2" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}>
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-medium text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
              </Link>
              <div className="relative">
                <button
                  onClick={() => setCreateOpen((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-gradient-primary px-3 py-2 text-sm font-medium text-on-primary shadow-primary transition hover:brightness-110"
                  aria-expanded={createOpen}
                  aria-haspopup="menu"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Create</span>
                </button>
                {createOpen && (
                  <div role="menu" className="absolute right-0 top-12 z-40 w-56 rounded-xl border border-border bg-surface p-2 shadow-lift">
                    {CREATE_ITEMS.map((item) => (
                      <Link key={item.href} href={item.href} role="menuitem" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-text hover:bg-surface-2">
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
                  <div role="menu" className="absolute right-0 top-12 z-40 w-60 rounded-xl border border-border bg-surface p-2 shadow-lift">
                    <div className="border-b border-border px-3 py-2">
                      <p className="truncate text-sm font-medium">{user.fullName}</p>
                      <div className="mt-1"><RoleChip user={user} /></div>
                    </div>
                    <Link href="/profile" role="menuitem" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><User className="h-4 w-4 text-primary" />{t('nav.profile')}</Link>
                    <Link href="/notifications/preferences" role="menuitem" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><Bell className="h-4 w-4 text-primary" />Notification settings</Link>
                    {isAdmin && <Link href="/admin" role="menuitem" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><Settings2 className="h-4 w-4 text-primary" />{t('nav.admin')}</Link>}
                    <button onClick={() => void logout()} role="menuitem" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/5"><LogOut className="h-4 w-4" />Log out</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 md:px-8 md:pb-12">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main navigation">
        {NAV_GROUPS.flatMap((g) => g.items)
          .filter((item) => ['home', 'community', 'complaints', 'activities', 'assistant'].includes(item.key))
          .map((item) => (
            <Link key={item.key} href={item.href} className={cn('flex min-w-[3.5rem] flex-col items-center gap-0.5 p-2 text-[10px]', isActive(item.href) ? 'font-medium text-primary' : 'text-text-muted')}>
              <item.icon className="h-5 w-5" aria-hidden="true" />
              {t(`nav.${item.key}`)}
            </Link>
          ))}
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 md:hidden" onClick={() => setMenuOpen(false)} role="presentation">
          <div className="flex h-full w-72 flex-col overflow-y-auto bg-gradient-warm p-4 shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-primary font-bold text-on-primary">B</span>
                <div>
                  <p className="truncate text-sm font-semibold">{user.fullName}</p>
                  <RoleChip user={user} />
                </div>
              </div>
              <button onClick={() => setMenuOpen(false)} className="rounded p-1 text-text-muted hover:bg-surface-2" aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-faint">{group.label}</p>
                  <div className="space-y-1">{group.items.map((item) => navLink(item, () => setMenuOpen(false)))}</div>
                </div>
              ))}
              <div className="space-y-1 border-t border-border pt-3">
                {navLink({ key: 'notifications', href: '/notifications', icon: Bell }, () => setMenuOpen(false))}
                {navLink({ key: 'profile', href: '/profile', icon: User }, () => setMenuOpen(false))}
                {isAdmin && navLink({ key: 'admin', href: '/admin', icon: Settings2 }, () => setMenuOpen(false))}
                <button onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-danger hover:bg-danger/5"><LogOut className="h-5 w-5" />Log out</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  House,
  AlertTriangle,
  Megaphone,
  ShieldCheck,
  CalendarDays,
  ParkingCircle,
  Grid3x3,
  FolderOpen,
  Phone,
  Sparkles,
  Tags,
  KeyRound,
  ScrollText,
  ArrowLeft,
  Lightbulb,
  Send,
  Database,
  Ticket,
  Menu,
  X,
  Bell,
  LogOut,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';
import { RoleChip, roleLabel } from '@/components/role-chip';

type RoleKey = 'super' | 'committee' | 'moderator';
type NavItem = { key: string; href: string; icon: LucideIcon; roles: RoleKey[] };
const ALL: RoleKey[] = ['super', 'committee', 'moderator'];
const COMMITTEE: RoleKey[] = ['super', 'committee'];

const ADMIN_GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: 'groupOverview',
    items: [{ key: 'dashboard', href: '/admin', icon: LayoutDashboard, roles: ALL }],
  },
  {
    key: 'groupPeople',
    items: [
      { key: 'registrations', href: '/admin/registrations', icon: UserCheck, roles: COMMITTEE },
      { key: 'inviteCodes', href: '/admin/invite-codes', icon: Ticket, roles: COMMITTEE },
      { key: 'residents', href: '/admin/residents', icon: Users, roles: COMMITTEE },
      { key: 'households', href: '/admin/households', icon: House, roles: COMMITTEE },
      { key: 'dataRequests', href: '/admin/data-requests', icon: Database, roles: COMMITTEE },
    ],
  },
  {
    key: 'groupOperations',
    items: [
      { key: 'complaints', href: '/admin/complaints', icon: AlertTriangle, roles: COMMITTEE },
      { key: 'announcements', href: '/admin/announcements', icon: Megaphone, roles: COMMITTEE },
      { key: 'moderation', href: '/admin/moderation', icon: ShieldCheck, roles: ALL },
      { key: 'activities', href: '/admin/activities', icon: CalendarDays, roles: COMMITTEE },
      { key: 'suggestions', href: '/admin/suggestions', icon: Lightbulb, roles: COMMITTEE },
      { key: 'parkRequests', href: '/admin/park-requests', icon: ParkingCircle, roles: COMMITTEE },
      { key: 'board', href: '/admin/board', icon: Grid3x3, roles: COMMITTEE },
      { key: 'documents', href: '/admin/documents', icon: FolderOpen, roles: COMMITTEE },
      { key: 'contacts', href: '/admin/contacts', icon: Phone, roles: COMMITTEE },
    ],
  },
  {
    key: 'groupInsights',
    items: [
      { key: 'ai', href: '/admin/ai', icon: Sparkles, roles: COMMITTEE },
      { key: 'digest', href: '/admin/digest', icon: Send, roles: COMMITTEE },
      { key: 'audit', href: '/admin/audit', icon: ScrollText, roles: COMMITTEE },
      { key: 'categories', href: '/admin/settings', icon: Tags, roles: ['super'] },
      { key: 'roles', href: '/admin/roles', icon: KeyRound, roles: ['super'] },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else if (!user.isCommitteeAdmin && !user.isSuperAdmin && !user.isModerator) router.replace('/');
    }
  }, [loading, user, router]);

  useEffect(() => setOpen(false), [pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-warm">
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 animate-pulse place-items-center rounded-2xl bg-gradient-primary text-2xl font-bold text-on-primary shadow-primary">B</div>
          <p className="text-sm text-text-muted">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  const roles: RoleKey[] = [
    ...(user.isSuperAdmin ? ['super' as const] : []),
    ...(user.isCommitteeAdmin ? ['committee' as const] : []),
    ...(user.isModerator ? ['moderator' as const] : []),
  ];
  const isVisible = (item: NavItem) => item.roles.some((role) => roles.includes(role));
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`));

  const navLink = (item: NavItem, onClick?: () => void) => {
    const active = isActive(item.href);
    return (
      <Link
        key={item.key}
        href={item.href}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2.5 rounded-full px-3 py-2 text-sm font-semibold transition',
          active
            ? 'bg-white text-navy shadow-[0_8px_20px_-12px_rgba(255,255,255,0.55)]'
            : 'text-white/70 hover:bg-white/8 hover:text-white',
        )}
      >
        <span
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-full transition',
            active ? 'bg-gradient-primary text-white' : 'bg-white/8 text-white/70',
          )}
        >
          <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="truncate">{t(`admin.${item.key}`)}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col self-start bg-navy px-3 py-5 text-white shadow-[12px_0_40px_-24px_rgba(15,23,42,0.55)] md:flex">
        <div className="mb-5 flex items-center gap-2.5 px-2">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-primary text-sm font-bold text-white shadow-primary">B</span>
          <div className="min-w-0">
            <p className="font-bold leading-tight text-white">Blessed Garden</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">{t('nav.admin')}</p>
          </div>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto" aria-label="Admin navigation">
          <div className="space-y-4">
            {ADMIN_GROUPS.map((group) => {
              const items = group.items.filter(isVisible);
              if (!items.length) return null;
              return (
                <div key={group.key}>
                  <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">{t(`admin.${group.key}`)}</p>
                  <div className="rounded-3xl bg-white/5 p-1.5 backdrop-blur-sm">
                    <div className="flex flex-col gap-1">{items.map((item) => navLink(item))}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </nav>
        <div className="mt-auto shrink-0 space-y-2 pt-4">
          <Link href="/notifications" className="flex items-center gap-2.5 rounded-full px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/8 hover:text-white">
            <Bell className="h-4 w-4" />{t('nav.notifications')}
          </Link>
          <Link href="/" className="flex items-center gap-2.5 rounded-full px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/8 hover:text-white">
            <ArrowLeft className="h-4 w-4" />{t('nav.home')}
          </Link>
          <div className="rounded-3xl border border-white/10 bg-white/8 p-3 backdrop-blur-md">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">Signed in as</p>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-primary text-sm font-semibold text-white">{user.fullName.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
                <p className="truncate text-[11px] text-white/50">{roleLabel(user)}</p>
              </div>
            </div>
            <div className="mt-2"><RoleChip user={user} tone="muted" /></div>
            <button onClick={() => void logout()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110">
              <LogOut className="h-3.5 w-3.5" />Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/70 bg-white/72 px-4 backdrop-blur-md md:hidden">
          <button onClick={() => setOpen(true)} className="rounded-xl p-2 text-text-muted hover:bg-surface-2" aria-label="Open admin menu"><Menu className="h-6 w-6" /></button>
          <span className="font-semibold">{t('nav.admin')}</span>
          <div className="ml-auto"><RoleChip user={user} /></div>
        </header>
        <main className="app-main mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-navy/50 md:hidden" onClick={() => setOpen(false)} role="presentation">
          <div className="flex h-full w-72 flex-col overflow-y-auto bg-navy p-4 text-white shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-semibold">{t('nav.admin')}</p>
                <p className="text-[11px] text-white/50">{roleLabel(user)}</p>
              </div>
              <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10" aria-label="Close admin menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4">
              {ADMIN_GROUPS.map((group) => {
                const items = group.items.filter(isVisible);
                if (!items.length) return null;
                return (
                  <div key={group.key}>
                    <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">{t(`admin.${group.key}`)}</p>
                    <div className="rounded-3xl bg-white/5 p-1.5">
                      <div className="space-y-1">{items.map((item) => navLink(item, () => setOpen(false)))}</div>
                    </div>
                  </div>
                );
              })}
              <div className="space-y-1 border-t border-white/10 pt-3">
                <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-full px-3 py-2 text-sm font-semibold text-white/70 hover:bg-white/8"><ArrowLeft className="h-4 w-4" />{t('nav.home')}</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

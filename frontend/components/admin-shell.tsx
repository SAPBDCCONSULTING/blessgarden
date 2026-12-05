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
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';
import { RoleChip } from '@/components/role-chip';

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
  const { user, loading } = useAuth();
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
          <div className="mx-auto mb-4 grid h-12 w-12 animate-pulse place-items-center rounded-xl bg-gradient-primary text-2xl font-bold text-on-primary shadow-primary">B</div>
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

  const navLink = (item: NavItem, onClick?: () => void) => (
    <Link
      key={item.key}
      href={item.href}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
        isActive(item.href) ? 'bg-gradient-primary font-medium text-on-primary shadow-primary' : 'text-text-muted hover:bg-surface-2 hover:text-text',
      )}
    >
      <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{t(`admin.${item.key}`)}</span>
    </Link>
  );

  return (
    <div className="min-h-screen bg-bg md:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/70 bg-surface md:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-lg font-bold text-on-primary shadow-primary">B</span>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">Blessed Garden</p>
            <p className="text-xs text-text-muted">{t('nav.admin')}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4" aria-label="Admin navigation">
          {ADMIN_GROUPS.map((group) => {
            const items = group.items.filter(isVisible);
            if (!items.length) return null;
            return (
              <div key={group.key}>
                <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-faint">{t(`admin.${group.key}`)}</p>
                <div className="space-y-0.5">{items.map((item) => navLink(item))}</div>
              </div>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <Link href="/notifications" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-2"><Bell className="h-4 w-4" />{t('nav.notifications')}</Link>
          <Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-2"><ArrowLeft className="h-4 w-4" />{t('nav.home')}</Link>
          <div className="px-3 pt-2"><RoleChip user={user} /></div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/70 bg-surface/90 px-4 backdrop-blur-md md:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-text-muted hover:bg-surface-2" aria-label="Open admin menu"><Menu className="h-6 w-6" /></button>
          <span className="font-semibold">{t('nav.admin')}</span>
          <div className="ml-auto"><RoleChip user={user} /></div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 md:hidden" onClick={() => setOpen(false)} role="presentation">
          <div className="flex h-full w-72 flex-col overflow-y-auto bg-gradient-warm p-4 shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-semibold">{t('nav.admin')}</p>
                <RoleChip user={user} />
              </div>
              <button onClick={() => setOpen(false)} className="rounded p-1 text-text-muted hover:bg-surface-2" aria-label="Close admin menu"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4">
              {ADMIN_GROUPS.map((group) => {
                const items = group.items.filter(isVisible);
                if (!items.length) return null;
                return (
                  <div key={group.key}>
                    <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-text-faint">{t(`admin.${group.key}`)}</p>
                    <div className="space-y-0.5">{items.map((item) => navLink(item, () => setOpen(false)))}</div>
                  </div>
                );
              })}
              <div className="space-y-1 border-t border-border pt-3">
                <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-2"><ArrowLeft className="h-4 w-4" />{t('nav.home')}</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

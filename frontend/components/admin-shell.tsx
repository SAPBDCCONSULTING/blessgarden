'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, Users, UserCheck, House, AlertTriangle, Megaphone, ShieldCheck, CalendarDays, ParkingCircle, Grid3x3, FolderOpen, Phone, Sparkles, Settings2, Tags, KeyRound, ScrollText, ArrowLeft, Lightbulb, Send, Database, Ticket } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';

const ADMIN_NAV = [
  { key: 'dashboard', href: '/admin', icon: LayoutDashboard },
  { key: 'registrations', href: '/admin/registrations', icon: UserCheck },
  { key: 'inviteCodes', href: '/admin/invite-codes', icon: Ticket },
  { key: 'residents', href: '/admin/residents', icon: Users },
  { key: 'dataRequests', href: '/admin/data-requests', icon: Database },
  { key: 'households', href: '/admin/households', icon: House },
  { key: 'complaints', href: '/admin/complaints', icon: AlertTriangle },
  { key: 'announcements', href: '/admin/announcements', icon: Megaphone },
  { key: 'moderation', href: '/admin/moderation', icon: ShieldCheck },
  { key: 'activities', href: '/admin/activities', icon: CalendarDays },
  { key: 'suggestions', href: '/admin/suggestions', icon: Lightbulb },
  { key: 'parkRequests', href: '/admin/park-requests', icon: ParkingCircle },
  { key: 'board', href: '/admin/board', icon: Grid3x3 },
  { key: 'documents', href: '/admin/documents', icon: FolderOpen },
  { key: 'contacts', href: '/admin/contacts', icon: Phone },
  { key: 'ai', href: '/admin/ai', icon: Sparkles },
  { key: 'digest', href: '/admin/digest', icon: Send },
  { key: 'categories', href: '/admin/settings', icon: Tags },
  { key: 'roles', href: '/admin/roles', icon: KeyRound },
  { key: 'audit', href: '/admin/audit', icon: ScrollText },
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

  if (loading || !user) return <p className="p-8 text-text-muted">{t('common.loading')}</p>;

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-64 flex-col border-r border-border bg-surface md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-on-primary font-bold">B</span>
          <div>
            <p className="font-semibold leading-tight">BlockCircle</p>
            <p className="text-xs text-text-muted">{t('nav.admin')}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-auto px-3">
          {ADMIN_NAV.map(({ key, href, icon: Icon }) => (
            <Link key={key} href={href} className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-2 hover:text-text', pathname === href && 'bg-primary-soft text-primary font-medium')}>
              <Icon className="h-5 w-5" />{t(`admin.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="border-t border-border p-3">
          <Link href="/" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-2">
            <ArrowLeft className="h-5 w-5" />{t('nav.home')}
          </Link>
        </div>
      </aside>

      <div className="flex-1">
        <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-3 md:hidden">
          <Link href="/" className="font-semibold">← Admin</Link>
          <button onClick={() => setOpen(true)} className="rounded bg-surface-2 px-3 py-1.5 text-sm">Menu</button>
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8">{children}</main>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setOpen(false)}>
          <div className="h-full w-72 overflow-auto bg-surface p-4" onClick={(e) => e.stopPropagation()}>
            {ADMIN_NAV.map(({ key, href, icon: Icon }) => (
              <Link key={key} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-text-muted hover:bg-surface-2">
                <Icon className="h-5 w-5" />{t(`admin.${key}`)}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
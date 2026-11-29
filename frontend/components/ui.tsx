'use client';

import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';

export function Button({
  children,
  onClick,
  variant = 'primary',
  type = 'button',
  disabled,
  loading,
  className,
  href,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  type?: 'button' | 'submit';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  href?: string;
}) {
  const base = cn(
    'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 min-h-[44px]',
    variant === 'primary' && 'bg-primary text-on-primary hover:bg-primary-hover',
    variant === 'secondary' && 'bg-surface border border-border text-text hover:bg-surface-2',
    variant === 'ghost' && 'text-primary hover:bg-primary-soft',
    variant === 'danger' && 'bg-danger text-white hover:opacity-90',
    className,
  );
  if (href) return <Link href={href} className={base}>{children}</Link>;
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={base}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Input({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  inputMode,
  hint,
  required,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  hint?: string;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1">
      {label && <span className="block text-sm font-medium text-text-muted">{label}</span>}
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 focus:border-primary outline-none"
      />
      {hint && <span className="block text-xs text-text-faint">{hint}</span>}
    </label>
  );
}

export function Textarea({
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  required,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1">
      {label && <span className="block text-sm font-medium text-text-muted">{label}</span>}
      <textarea
        value={value}
        rows={rows}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 focus:border-primary outline-none"
      />
    </label>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  placeholder = 'Select…',
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1">
      {label && <span className="block text-sm font-medium text-text-muted">{label}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 focus:border-primary outline-none"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function Card({ children, className, href }: { children: ReactNode; className?: string; href?: string }) {
  const cls = cn('rounded-xl border border-border bg-surface shadow-default p-4', className);
  if (href) return <Link href={href} className={cn(cls, 'block hover:border-primary')}>{children}</Link>;
  return <div className={cls}>{children}</div>;
}

export function Badge({ text, tone = 'default' }: { text: string; tone?: 'default' | 'critical' | 'muted' }) {
  return (
    <span className={cn(
      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
      tone === 'critical' && 'bg-danger/10 text-danger',
      tone === 'muted' && 'bg-surface-2 text-text-muted',
      tone === 'default' && 'bg-primary-soft text-primary',
    )}>
      {text}
    </span>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-32 items-center justify-center gap-3 text-sm text-text-muted">
      <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = /resolved|active|approved|published|completed/i.test(status)
    ? 'bg-success/10 text-success'
    : /rejected|closed|removed|cancelled/i.test(status)
      ? 'bg-surface-2 text-text-muted'
      : 'bg-warning/10 text-warning';
  return <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium', tone)}>{status.replaceAll('_', ' ')}</span>;
}
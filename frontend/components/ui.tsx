'use client';

import { cn } from '@/lib/utils';
import { Loader2, X } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useEffect } from 'react';

export function Button({
  children,
  onClick,
  variant = 'primary',
  type = 'button',
  disabled,
  loading,
  className,
  href,
  ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  type?: 'button' | 'submit';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  href?: string;
  ariaLabel?: string;
}) {
  const base = cn(
    'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-primary/40',
    variant === 'primary' && 'bg-gradient-primary text-on-primary shadow-primary hover:brightness-105 hover:shadow-lift active:translate-y-[-1px]',
    variant === 'secondary' && 'border border-border bg-white/80 text-text backdrop-blur hover:border-primary/40 hover:bg-info-soft hover:shadow-default',
    variant === 'ghost' && 'text-primary hover:bg-primary-soft',
    variant === 'danger' && 'bg-danger text-white hover:bg-danger/90 hover:shadow-default',
    className,
  );
  if (href) return <Link href={href} className={base} aria-label={ariaLabel}>{children}</Link>;
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={base} aria-label={ariaLabel}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

const fieldClass = 'min-h-[44px] w-full rounded-2xl border border-border bg-bg px-3 py-2.5 text-text shadow-inner transition-colors placeholder:text-text-faint hover:border-primary/30 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/15';

export function Input({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  inputMode,
  hint,
  required,
  className,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  hint?: string;
  required?: boolean;
  className?: string;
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
        className={cn(fieldClass, className)}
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
  className,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  className?: string;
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
        className={cn(fieldClass, 'resize-y', className)}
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
  className,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className="block space-y-1">
      {label && <span className="block text-sm font-medium text-text-muted">{label}</span>}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(fieldClass, 'pr-8', className)}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function Card({
  children,
  className,
  href,
  tone = 'default',
  interactive,
}: {
  children: ReactNode;
  className?: string;
  href?: string;
  tone?: 'default' | 'soft' | 'accent';
  interactive?: boolean;
}) {
  const cls = cn(
    'rounded-2xl border p-4 shadow-default transition-all duration-150',
    tone === 'default' && 'border-border bg-surface',
    tone === 'soft' && 'border-border/70 bg-gradient-soft',
    tone === 'accent' && 'border-primary/20 bg-primary-soft/40 shadow-primary/10',
    interactive && 'hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift',
    className,
  );
  if (href) return <Link href={href} className={cn(cls, 'block')}>{children}</Link>;
  return <div className={cls}>{children}</div>;
}

export type BadgeTone = 'default' | 'critical' | 'muted' | 'success' | 'warning' | 'info';

export function Badge({ text, tone = 'default' }: { text: string; tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        tone === 'critical' && 'bg-danger/10 text-danger',
        tone === 'muted' && 'bg-surface-2 text-text-muted',
        tone === 'default' && 'bg-primary-soft text-primary',
        tone === 'success' && 'bg-success/10 text-success',
        tone === 'warning' && 'bg-warning/10 text-warning',
        tone === 'info' && 'bg-info/10 text-info',
      )}
    >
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

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4 rounded-md', className)} aria-hidden="true" />;
}

export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-default">
      <Skeleton className="h-5 w-2/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className="mt-3 h-3 w-full" />
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
  breadcrumb,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  breadcrumb?: string[];
}) {
  return (
    <div className="mb-6">
      {breadcrumb && breadcrumb.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-text-faint">
          {breadcrumb.map((crumb, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden="true">/</span>}
              <span>{crumb}</span>
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-text-muted">{description}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      <div className="mt-4 h-1 w-16 rounded-full bg-gradient-primary" aria-hidden="true" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-white/60 px-6 py-12 text-center backdrop-blur">
      {icon && <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-primary text-white shadow-primary">{icon}</div>}
      <p className="font-semibold text-text">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-text-muted">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const text = status.replaceAll('_', ' ');
  if (/resolved|active|approved|published|completed|verified/i.test(status)) return <Badge text={text} tone="success" />;
  if (/rejected|closed|removed|cancelled|expired/i.test(status)) return <Badge text={text} tone="muted" />;
  if (/critical|overdue|urgent/i.test(status)) return <Badge text={text} tone="critical" />;
  return <Badge text={text} tone="warning" />;
}

export function MetricCard({
  label,
  value,
  detail,
  href,
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  href?: string;
  icon?: ReactNode;
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-text-muted">{label}</p>
        {icon && <span className="text-primary/70">{icon}</span>}
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-text">{value}</p>
      {detail && <p className="mt-1 text-xs text-text-faint">{detail}</p>}
    </>
  );
  return href ? (
    <Card href={href} interactive tone="soft" className="min-w-0">
      {content}
    </Card>
  ) : (
    <Card tone="soft" className="min-w-0">
      {content}
    </Card>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-text-muted hover:bg-surface-2" aria-label="Close dialog">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

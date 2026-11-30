'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tone = 'success' | 'error' | 'info';
type Toast = { id: number; message: string; tone: Tone };

interface ToastState {
  show: (message: string, tone?: Tone) => void;
}

const ToastContext = createContext<ToastState>({ show: () => undefined });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const show = useCallback((message: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((old) => [...old, { id, message, tone }]);
    window.setTimeout(() => setItems((old) => old.filter((t) => t.id !== id)), 4000);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-4 z-[60] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 md:bottom-6">
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'toast-enter pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-3 shadow-lift',
              item.tone === 'success' && 'border-success/30',
              item.tone === 'error' && 'border-danger/30',
              item.tone === 'info' && 'border-info/30',
            )}
          >
            {item.tone === 'success' && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />}
            {item.tone === 'error' && <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />}
            {item.tone === 'info' && <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" aria-hidden="true" />}
            <p className="flex-1 text-sm text-text">{item.message}</p>
            <button
              onClick={() => setItems((old) => old.filter((t) => t.id !== item.id))}
              className="rounded p-0.5 text-text-faint hover:bg-surface-2"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

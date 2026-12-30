import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem, ToastTone } from '../lib/ui';
import { cn } from '../lib/ui';

interface ToastsProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

const TONE_STYLES: Record<ToastTone, { box: string; Icon: typeof Info; iconClass: string }> = {
  success: { box: 'border-brand-200 bg-white', Icon: CheckCircle2, iconClass: 'text-brand-600' },
  info: { box: 'border-line bg-white', Icon: Info, iconClass: 'text-ink-500' },
  error: { box: 'border-red-200 bg-red-50', Icon: AlertTriangle, iconClass: 'text-red-600' },
};

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-5 right-4 z-[70] flex w-[calc(100%-2rem)] max-w-sm flex-col items-end gap-2 sm:right-6"
      aria-live="polite"
      data-testid="toast-region"
    >
      {toasts.map((toast) => {
        const tone = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            role="status"
            data-testid="toast"
            data-tone={toast.tone}
            className={cn(
              'ql-toast-enter pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-[12.5px] leading-snug text-ink-800 shadow-lift',
              tone.box,
            )}
          >
            <tone.Icon className={cn('mt-0.5 h-4 w-4 shrink-0', tone.iconClass)} />
            <p className="min-w-0 flex-1 break-words">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="-mr-1 -mt-0.5 rounded-lg p-1 text-ink-400 transition hover:bg-paper hover:text-ink-700"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
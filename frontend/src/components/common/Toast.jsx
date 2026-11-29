import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../utils/cn';

const TOAST_STYLES = {
  success: {
    container: 'border-success/30 bg-surface text-text-primary',
    iconClass: 'text-success',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'border-warning/40 bg-surface text-text-primary',
    iconClass: 'text-warning',
    Icon: AlertTriangle,
  },
  error: {
    container: 'border-error/40 bg-surface text-text-primary',
    iconClass: 'text-error',
    Icon: AlertCircle,
  },
  info: {
    container: 'border-primary/30 bg-surface text-text-primary',
    iconClass: 'text-primary',
    Icon: Info,
  },
};

function ToastItem({ toast, onDismiss }) {
  const config = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
  const { Icon } = config;

  useEffect(() => {
    if (!toast.duration) return undefined;
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, toast.duration);
    return () => clearTimeout(timer);
  }, [toast.id, toast.duration, onDismiss]);

  return (
    <div
      role="status"
      className={cn(
        'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border p-4 shadow-md',
        config.container
      )}
    >
      <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', config.iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {toast.title && (
          <p className="text-sm font-semibold text-text-primary">{toast.title}</p>
        )}
        {toast.message && (
          <p className="mt-0.5 text-sm text-text-secondary">{toast.message}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-text-secondary hover:bg-warm-white hover:text-text-primary cursor-pointer"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Renders active toast notifications stacked neatly without blocking page interaction.
 */
export function ToastContainer() {
  const toasts = useAppStore((state) => state.toasts);
  const removeToast = useAppStore((state) => state.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 lg:bottom-6"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={removeToast} />
      ))}
    </div>
  );
}

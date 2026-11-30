import { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Accessible modal dialog with large close button and Escape key support.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel = 'Close',
  className,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-text-primary/45 p-2 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'modal-title' : undefined}
      onClick={onClose}
    >
      <div
        className={cn(
          'flex max-h-[92dvh] w-full max-w-lg flex-col rounded-2xl border border-border-light bg-surface p-4 shadow-lg sm:p-6',
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border-light pb-3 sm:gap-4 sm:pb-4">
          <div className="min-w-0 space-y-1">
            {title && (
              <h2 id="modal-title" className="text-lg font-bold text-text-primary sm:text-xl">
                {title}
              </h2>
            )}
            {description && (
              <p className="text-xs text-text-secondary sm:text-sm">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border-light px-2.5 py-2 text-sm font-medium text-text-primary hover:bg-warm-white cursor-pointer sm:px-3"
            aria-label={closeLabel}
          >
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{closeLabel}</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto py-4">{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-light pt-3 sm:gap-3 sm:pt-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

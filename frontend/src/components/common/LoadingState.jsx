import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Accessible loading indicator with clear label text.
 */
export function LoadingState({ message = 'Loading...', className }) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-border-light bg-surface px-6 py-12 text-center',
        className
      )}
    >
      <Loader2
        className="h-8 w-8 animate-spin text-primary"
        aria-hidden="true"
      />
      <p className="text-base font-medium text-text-secondary">{message}</p>
    </div>
  );
}

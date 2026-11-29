import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../utils/cn';

/**
 * Friendly error state with optional retry action.
 */
export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
  retryLabel = 'Try Again',
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-error/25 bg-surface px-6 py-10 text-center',
        className
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-error">
        <AlertCircle className="h-7 w-7" aria-hidden="true" />
      </div>
      <h3 className="text-lg font-semibold text-text-primary">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-base text-text-secondary">
          {description}
        </p>
      )}
      {onRetry && (
        <div className="mt-5">
          <Button variant="outline" onClick={onRetry} leftIcon={RefreshCw}>
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

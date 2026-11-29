import { useId } from 'react';
import { cn } from '../../utils/cn';

/**
 * Accessible form input with large touch height, visible label, hint, and error state.
 */
export function Input({
  label,
  hint,
  error,
  leftIcon: LeftIcon,
  id,
  className,
  containerClassName,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-sm font-semibold text-text-primary"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {LeftIcon && (
          <LeftIcon
            className="pointer-events-none absolute left-3.5 h-5 w-5 text-text-secondary"
            aria-hidden="true"
          />
        )}
        <input
          id={inputId}
          className={cn(
            'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-text-primary placeholder:text-text-secondary/80 transition-colors',
            error
              ? 'border-error focus-visible:outline-error'
              : 'border-border-light hover:border-text-secondary/50',
            LeftIcon && 'pl-11',
            'disabled:bg-warm-white disabled:text-text-secondary disabled:cursor-not-allowed',
            className
          )}
          aria-invalid={Boolean(error)}
          {...props}
        />
      </div>
      {error ? (
        <p className="text-sm font-medium text-error" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-sm text-text-secondary">{hint}</p>
      )}
    </div>
  );
}

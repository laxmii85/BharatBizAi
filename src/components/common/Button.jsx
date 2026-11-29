import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-white hover:bg-primary-hover border border-transparent shadow-xs',
  secondary:
    'bg-soft-mint text-deep-teal hover:bg-[#CBE5DB] border border-transparent',
  outline:
    'bg-surface text-text-primary border border-border-light hover:bg-warm-white',
  ghost:
    'bg-transparent text-text-primary hover:bg-soft-mint/60 border border-transparent',
  danger:
    'bg-error text-white hover:bg-red-700 border border-transparent shadow-xs',
};

const SIZE_CLASSES = {
  sm: 'min-h-10 px-3.5 py-2 text-sm gap-2',
  md: 'min-h-12 px-5 py-2.5 text-base gap-2.5',
  lg: 'min-h-14 px-6 py-3.5 text-base gap-3',
};

/**
 * Large, touch-friendly button component with clear label and optional icons.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  fullWidth = false,
  loading = false,
  disabled = false,
  className,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center justify-center rounded-xl font-medium transition-colors cursor-pointer select-none',
        'disabled:opacity-60 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        LeftIcon && <LeftIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
      {!loading && RightIcon && (
        <RightIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}

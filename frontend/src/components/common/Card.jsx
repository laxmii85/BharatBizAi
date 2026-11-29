import { cn } from '../../utils/cn';

const CARD_VARIANTS = {
  default: 'bg-surface border-border-light',
  mint: 'bg-soft-mint/60 border-soft-mint',
  ai: 'bg-ai-accent/70 border-[#DFC9FF]',
};

const PADDING_CLASSES = {
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

/**
 * Reusable surface container with consistent border radius, border, and spacing.
 */
export function Card({
  children,
  title,
  subtitle,
  headerAction,
  variant = 'default',
  padding = 'md',
  className,
  ...props
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border',
        CARD_VARIANTS[variant] || CARD_VARIANTS.default,
        PADDING_CLASSES[padding] || PADDING_CLASSES.md,
        className
      )}
      {...props}
    >
      {(title || subtitle || headerAction) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            {title && (
              <h2 className="text-lg font-semibold text-text-primary">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-sm text-text-secondary">{subtitle}</p>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

import { Inbox } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Clear, approachable empty state for modules awaiting data or setup.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-light bg-surface px-6 py-10 text-center',
        className
      )}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-soft-mint text-deep-teal">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </div>
      {title && (
        <h3 className="text-lg font-semibold text-text-primary">{title}</h3>
      )}
      {description && (
        <p className="mt-1.5 max-w-md text-base text-text-secondary">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

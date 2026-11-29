import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

const DATE_RANGES = ['today', 'week', 'month', 'custom'];

/**
 * Shared date range selector (Today, This week, This month, Custom date range).
 */
export function DateFilterBar({
  range,
  startDate,
  endDate,
  onRangeChange,
  onStartDateChange,
  onEndDateChange,
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label={t('transactions.filters.dateLabel')}
        className="flex flex-wrap gap-2"
      >
        {DATE_RANGES.map((item) => {
          const isActive = range === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onRangeChange(item)}
              aria-pressed={isActive}
              className={cn(
                'min-h-10 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer',
                isActive
                  ? 'border-primary bg-primary text-white'
                  : 'border-border-light bg-surface text-text-primary hover:bg-soft-mint/50'
              )}
            >
              {t(`transactions.dateRanges.${item}`)}
            </button>
          );
        })}
      </div>

      {range === 'custom' && (
        <div className="grid gap-3 rounded-xl border border-border-light bg-warm-white p-3 sm:max-w-md sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-text-secondary">
            <span>{t('transactions.filters.fromDate')}</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="min-h-10 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-sm text-text-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-text-secondary">
            <span>{t('transactions.filters.toDate')}</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="min-h-10 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-sm text-text-primary"
            />
          </label>
        </div>
      )}
    </div>
  );
}

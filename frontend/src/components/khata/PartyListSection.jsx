import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Phone,
  Plus,
  Search,
  Truck,
  Users,
} from 'lucide-react';
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from '../common';
import { useTranslation } from '../../i18n/useTranslation';
import { INDIA_COUNTRY_CODE, ROUTES } from '../../utils/constants';
import { cn } from '../../utils/cn';

/**
 * Shared Customer/Supplier listing component with search, loading/error/empty states,
 * and backend-provided outstanding balance display.
 */
export function PartyListSection({
  partyType,
  parties,
  searchQuery,
  onSearchChange,
  isLoading,
  error,
  onRetry,
  onAddClick,
}) {
  const { t } = useTranslation();
  const isSupplier = partyType === 'supplier';
  const Icon = isSupplier ? Truck : Users;

  const addButtonLabel = isSupplier
    ? t('khata.addSupplier')
    : t('khata.addCustomer');

  const basePath = isSupplier ? ROUTES.SUPPLIERS : ROUTES.CUSTOMERS;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          containerClassName="flex-1"
          leftIcon={Search}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('khata.searchPlaceholder')}
          aria-label={t('khata.searchPlaceholder')}
        />

        <Button
          size="md"
          leftIcon={Plus}
          onClick={onAddClick}
          className="sm:shrink-0"
        >
          {addButtonLabel}
        </Button>
      </div>

      {isLoading ? (
        <LoadingState message={t('common.loading')} />
      ) : error ? (
        <ErrorState
          title={t('khata.loadError')}
          onRetry={onRetry}
          retryLabel={t('common.retry')}
        />
      ) : parties.length === 0 ? (
        <EmptyState
          icon={Icon}
          title={
            isSupplier
              ? t('khata.emptySuppliersTitle')
              : t('khata.emptyCustomersTitle')
          }
          description={
            isSupplier
              ? t('khata.emptySuppliersDesc')
              : t('khata.emptyCustomersDesc')
          }
          action={
            <Button leftIcon={Plus} onClick={onAddClick}>
              {addButtonLabel}
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {parties.map((party) => {
            const balance = Number(party.outstanding_balance || 0);
            const hasBalance = balance > 0;

            return (
              <li key={party.id}>
                <Link
                  to={`${basePath}/${party.id}`}
                  className="flex flex-col gap-3 rounded-2xl border border-border-light bg-surface p-4 transition-colors hover:border-primary/40 hover:bg-soft-mint/25 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-base font-bold text-text-primary">
                        {party.name}
                      </p>
                      {party.phone && (
                        <p className="flex items-center gap-1.5 text-sm text-text-secondary">
                          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {INDIA_COUNTRY_CODE} {party.phone}
                          </span>
                        </p>
                      )}
                      {party.notes && (
                        <p className="truncate text-xs text-text-secondary">
                          {party.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border-light pt-3 sm:border-t-0 sm:pt-0">
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-medium text-text-secondary">
                        {t('khata.outstandingBalance')}
                      </p>
                      <p
                        className={cn(
                          'text-lg font-bold',
                          hasBalance
                            ? isSupplier
                              ? 'text-warning'
                              : 'text-deep-teal'
                            : 'text-success'
                        )}
                      >
                        {hasBalance
                          ? `₹${balance.toLocaleString('en-IN')}`
                          : t('khata.settledLabel')}
                      </p>
                    </div>

                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                      <span className="hidden sm:inline">
                        {t('khata.viewLedger')}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

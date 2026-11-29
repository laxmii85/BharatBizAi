import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Plus, Search, Upload } from 'lucide-react';
import {
  Button,
  Card,
  DateFilterBar,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from '../components/common';
import {
  AddTransactionModal,
  TransactionDetailModal,
} from '../components/transactions';
import { transactionsService } from '../services/transactionsService';
import { useTranslation } from '../i18n/useTranslation';
import { ROUTES } from '../utils/constants';
import { cn } from '../utils/cn';

const TYPE_FILTERS = [
  'all',
  'sale',
  'credit_sale',
  'expense',
  'purchase',
  'customer_payment',
  'supplier_payment',
];

/**
 * Transactions listing page with search, date filters, type filters,
 * manual transaction form, and detail view.
 */
export function TransactionsPage() {
  const { t } = useTranslation();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [range, setRange] = useState('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    setError(false);
    try {
      const data = await transactionsService.getTransactions({
        search: debouncedSearch,
        type: selectedType,
        range,
        startDate,
        endDate,
      });
      setTransactions(data.items || []);
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, selectedType, range, startDate, endDate]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <ArrowLeftRight className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary">
                {t('transactions.title')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('transactions.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link to={ROUTES.IMPORTS}>
              <Button variant="outline" size="md" leftIcon={Upload}>
                {t('nav.imports')}
              </Button>
            </Link>
            <Button
              size="md"
              leftIcon={Plus}
              onClick={() => setIsAddOpen(true)}
            >
              {t('transactions.addButton')}
            </Button>
          </div>
        </div>
      </Card>

      {/* Search & Filters */}
      <Card>
        <div className="space-y-4">
          <Input
            leftIcon={Search}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('transactions.searchPlaceholder')}
            aria-label={t('transactions.searchPlaceholder')}
          />

          <DateFilterBar
            range={range}
            startDate={startDate}
            endDate={endDate}
            onRangeChange={setRange}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
          />

          <div
            role="group"
            aria-label={t('transactions.filters.typeLabel')}
            className="flex flex-wrap gap-2 border-t border-border-light pt-3"
          >
            {TYPE_FILTERS.map((typeKey) => {
              const isActive = selectedType === typeKey;
              const label =
                typeKey === 'all'
                  ? t('transactions.filters.allTypes')
                  : t(`transactions.types.${typeKey}`);
              return (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => setSelectedType(typeKey)}
                  aria-pressed={isActive}
                  className={cn(
                    'min-h-10 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer sm:text-sm',
                    isActive
                      ? 'border-primary bg-soft-mint text-deep-teal'
                      : 'border-border-light bg-warm-white text-text-secondary hover:text-text-primary'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Transaction Listing */}
      <Card>
        {isLoading ? (
          <LoadingState message={t('common.loading')} />
        ) : error ? (
          <ErrorState
            title={t('transactions.loadError')}
            onRetry={loadTransactions}
            retryLabel={t('common.retry')}
          />
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title={t('transactions.emptyTitle')}
            description={t('transactions.emptyDesc')}
            action={
              <Button leftIcon={Plus} onClick={() => setIsAddOpen(true)}>
                {t('transactions.addButton')}
              </Button>
            }
          />
        ) : (
          <>
            {/* Mobile Cards */}
            <ul className="space-y-3 sm:hidden">
              {transactions.map((txn) => (
                <li key={txn.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedTransaction(txn)}
                    className="w-full rounded-xl border border-border-light bg-warm-white p-3.5 text-left space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text-secondary">
                        {txn.date}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                          txn.status === 'completed'
                            ? 'bg-soft-mint text-success'
                            : 'bg-amber-50 text-warning border border-warning/25'
                        )}
                      >
                        {t(`transactions.statuses.${txn.status || 'completed'}`)}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-text-primary">
                          {txn.party || '—'}
                        </p>
                        <p className="truncate text-xs text-text-secondary">
                          {txn.description}
                        </p>
                      </div>
                      <p className="shrink-0 text-base font-bold text-deep-teal">
                        ₹{Number(txn.amount || 0).toLocaleString('en-IN')}
                      </p>
                    </div>

                    <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-text-secondary border border-border-light">
                      {t(`transactions.types.${txn.transaction_type}`)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-light text-xs font-semibold text-text-secondary uppercase">
                    <th className="py-3 pr-4">{t('transactions.fields.date')}</th>
                    <th className="py-3 pr-4">{t('transactions.fields.type')}</th>
                    <th className="py-3 pr-4">{t('transactions.fields.party')}</th>
                    <th className="py-3 pr-4">
                      {t('transactions.fields.description')}
                    </th>
                    <th className="py-3 pr-4 text-right">
                      {t('transactions.fields.amount')}
                    </th>
                    <th className="py-3 text-right">
                      {t('transactions.fields.status')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light">
                  {transactions.map((txn) => (
                    <tr
                      key={txn.id}
                      onClick={() => setSelectedTransaction(txn)}
                      className="transition-colors hover:bg-warm-white cursor-pointer"
                    >
                      <td className="py-3.5 pr-4 whitespace-nowrap text-text-secondary font-medium">
                        {txn.date}
                      </td>
                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <span className="rounded-full bg-soft-mint px-2.5 py-1 text-xs font-semibold text-deep-teal">
                          {t(`transactions.types.${txn.transaction_type}`)}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-text-primary">
                        {txn.party || '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-text-secondary">
                        {txn.description || '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-right whitespace-nowrap font-bold text-text-primary">
                        ₹{Number(txn.amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            txn.status === 'completed'
                              ? 'bg-soft-mint text-success'
                              : 'bg-amber-50 text-warning border border-warning/25'
                          )}
                        >
                          {t(`transactions.statuses.${txn.status || 'completed'}`)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <AddTransactionModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onCreated={loadTransactions}
      />

      <TransactionDetailModal
        transaction={selectedTransaction}
        onClose={() => setSelectedTransaction(null)}
      />
    </div>
  );
}

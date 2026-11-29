import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Mic,
  TrendingDown,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import {
  Button,
  Card,
  DateFilterBar,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/common';
import { DashboardCharts } from '../components/dashboard';
import { TransactionDetailModal } from '../components/transactions';
import { dashboardService } from '../services/dashboardService';
import { useTranslation } from '../i18n/useTranslation';
import { ROUTES } from '../utils/constants';
import { cn } from '../utils/cn';

/**
 * Simple Business Dashboard displaying backend-supplied KPIs, Recharts trends,
 * date filters, and recent activity.
 */
export function DashboardPage() {
  const { t } = useTranslation();

  const [range, setRange] = useState('week');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState(null);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    setError(false);
    try {
      const data = await dashboardService.getSummary({
        range,
        startDate,
        endDate,
      });
      setSummary(data);
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, [range, startDate, endDate]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const kpis = summary?.kpis || {};
  const recentTransactions = summary?.recent_transactions || [];

  const kpiCards = [
    {
      label: t('transactions.dashboard.totalSales'),
      value: kpis.total_sales,
      icon: TrendingUp,
      variant: 'mint',
      valueClass: 'text-deep-teal',
    },
    {
      label: t('transactions.dashboard.totalExpenses'),
      value: kpis.total_expenses,
      icon: TrendingDown,
      variant: 'default',
      valueClass: 'text-warning',
    },
    {
      label: t('transactions.dashboard.customersOwe'),
      value: kpis.customer_receivable,
      icon: Users,
      variant: 'default',
      valueClass: 'text-primary',
    },
    {
      label: t('transactions.dashboard.owedSuppliers'),
      value: kpis.supplier_payable,
      icon: Truck,
      variant: 'default',
      valueClass: 'text-text-primary',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Date Filters */}
      <Card>
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-text-primary">
                {t('transactions.dashboard.title')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('transactions.dashboard.subtitle')}
              </p>
            </div>

            <Link to={ROUTES.ASSISTANT} className="shrink-0">
              <Button variant="outline" leftIcon={Mic}>
                {t('dashboard.backToAssistant')}
              </Button>
            </Link>
          </div>

          <DateFilterBar
            range={range}
            startDate={startDate}
            endDate={endDate}
            onRangeChange={setRange}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
          />
        </div>
      </Card>

      {/* KPI Cards */}
      {isLoading ? (
        <LoadingState message={t('common.loading')} />
      ) : error ? (
        <ErrorState
          title={t('transactions.dashboard.loadError')}
          onRetry={loadSummary}
          retryLabel={t('common.retry')}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label} padding="sm" variant={item.variant}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-text-secondary uppercase">
                    {item.label}
                  </p>
                  <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                </div>
                <p className={cn('mt-2 text-2xl font-bold', item.valueClass)}>
                  ₹{Number(item.value ?? 0).toLocaleString('en-IN')}
                </p>
              </Card>
            );
          })}
        </div>
      )}

      {/* Recharts Visualizations */}
      <DashboardCharts
        salesSeries={summary?.sales_series}
        expensesSeries={summary?.expenses_series}
        comparisonSeries={summary?.comparison_series}
        isLoading={isLoading}
        error={error}
        onRetry={loadSummary}
      />

      {/* Recent Activity */}
      <Card
        title={t('transactions.dashboard.recentTitle')}
        headerAction={
          <Link to={ROUTES.TRANSACTIONS}>
            <Button variant="ghost" size="sm" rightIcon={ArrowRight}>
              {t('transactions.viewAll')}
            </Button>
          </Link>
        }
      >
        {isLoading ? (
          <LoadingState message={t('common.loading')} className="border-0 py-8" />
        ) : error ? (
          <ErrorState
            title={t('transactions.dashboard.loadError')}
            onRetry={loadSummary}
            retryLabel={t('common.retry')}
            className="border-0 py-8"
          />
        ) : recentTransactions.length === 0 ? (
          <EmptyState
            title={t('transactions.dashboard.noRecentActivity')}
            className="border-0 bg-warm-white py-8"
          />
        ) : (
          <ul className="divide-y divide-border-light">
            {recentTransactions.map((txn) => (
              <li key={txn.id}>
                <button
                  type="button"
                  onClick={() => setSelectedTransaction(txn)}
                  className="flex w-full flex-col gap-2 py-3.5 text-left transition-colors hover:bg-warm-white rounded-xl px-2 sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-text-secondary">
                        {txn.date}
                      </span>
                      <span className="rounded-full bg-soft-mint px-2.5 py-0.5 text-xs font-semibold text-deep-teal">
                        {t(`transactions.types.${txn.transaction_type}`)}
                      </span>
                    </div>
                    <p className="truncate text-sm font-semibold text-text-primary">
                      {txn.description || txn.party}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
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
                    <span className="text-base font-bold text-text-primary">
                      ₹{Number(txn.amount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <TransactionDetailModal
        transaction={selectedTransaction}
        onClose={() => setSelectedTransaction(null)}
      />
    </div>
  );
}

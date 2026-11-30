import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Card, EmptyState, ErrorState, LoadingState } from '../common';
import { useTranslation } from '../../i18n/useTranslation';

function formatRupee(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function SingleSeriesChartCard({
  title,
  data,
  barColor,
  seriesName,
  isLoading,
  error,
  onRetry,
  emptyTitle,
  retryLabel,
  loadingLabel,
}) {
  return (
    <Card title={title} className="min-w-0 overflow-hidden">
      {isLoading ? (
        <LoadingState message={loadingLabel} className="border-0 py-10" />
      ) : error ? (
        <ErrorState
          title={title}
          onRetry={onRetry}
          retryLabel={retryLabel}
          className="border-0 py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title={emptyTitle}
          className="border-0 bg-warm-white py-8"
        />
      ) : (
        <div className="h-64 w-full min-w-0 overflow-hidden">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#64748B', fontSize: 12 }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#64748B', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <Tooltip
                formatter={(val) => [formatRupee(val), seriesName]}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '12px',
                  fontSize: '13px',
                }}
              />
              <Bar
                dataKey="amount"
                name={seriesName}
                fill={barColor}
                radius={[8, 8, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

/**
 * Dashboard Recharts visualizations: Sales chart, Expenses chart,
 * and optional Comparison chart when supplied by backend.
 */
export function DashboardCharts({
  salesSeries,
  expensesSeries,
  comparisonSeries,
  isLoading,
  error,
  onRetry,
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <SingleSeriesChartCard
          title={t('transactions.dashboard.salesChartTitle')}
          data={salesSeries}
          barColor="#0F766E"
          seriesName={t('transactions.dashboard.totalSales')}
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          emptyTitle={t('transactions.dashboard.noChartData')}
          retryLabel={t('common.retry')}
          loadingLabel={t('common.loading')}
        />

        <SingleSeriesChartCard
          title={t('transactions.dashboard.expensesChartTitle')}
          data={expensesSeries}
          barColor="#D97706"
          seriesName={t('transactions.dashboard.totalExpenses')}
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          emptyTitle={t('transactions.dashboard.noChartData')}
          retryLabel={t('common.retry')}
          loadingLabel={t('common.loading')}
        />
      </div>

      {!isLoading &&
        !error &&
        Array.isArray(comparisonSeries) &&
        comparisonSeries.length > 0 && (
          <Card title={t('transactions.dashboard.comparisonChartTitle')} className="min-w-0 overflow-hidden">
            <div className="h-64 w-full min-w-0 overflow-hidden">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={comparisonSeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val, name) => [formatRupee(val), name]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '12px',
                      fontSize: '13px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '13px' }} />
                  <Bar
                    dataKey="sales"
                    name={t('transactions.dashboard.totalSales')}
                    fill="#0F766E"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="expenses"
                    name={t('transactions.dashboard.totalExpenses')}
                    fill="#D97706"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
    </div>
  );
}

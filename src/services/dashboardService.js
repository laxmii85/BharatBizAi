import apiClient from './apiClient';
import { getMockTransactionsSnapshot } from './transactionsService';

const MOCK_SUMMARIES_BY_RANGE = {
  today: {
    kpis: {
      total_sales: 4250,
      total_expenses: 850,
      customer_receivable: 3650,
      supplier_payable: 7200,
    },
    sales_series: [
      { label: 'Morning', amount: 1400 },
      { label: 'Afternoon', amount: 1650 },
      { label: 'Evening', amount: 1200 },
    ],
    expenses_series: [
      { label: 'Morning', amount: 350 },
      { label: 'Afternoon', amount: 500 },
      { label: 'Evening', amount: 0 },
    ],
    comparison_series: [
      { label: 'Morning', sales: 1400, expenses: 350 },
      { label: 'Afternoon', sales: 1650, expenses: 500 },
      { label: 'Evening', sales: 1200, expenses: 0 },
    ],
  },
  week: {
    kpis: {
      total_sales: 26400,
      total_expenses: 6850,
      customer_receivable: 3650,
      supplier_payable: 7200,
    },
    sales_series: [
      { label: 'Mon', amount: 3200 },
      { label: 'Tue', amount: 4100 },
      { label: 'Wed', amount: 3800 },
      { label: 'Thu', amount: 4600 },
      { label: 'Fri', amount: 5450 },
      { label: 'Sat', amount: 5250 },
    ],
    expenses_series: [
      { label: 'Mon', amount: 900 },
      { label: 'Tue', amount: 1200 },
      { label: 'Wed', amount: 750 },
      { label: 'Thu', amount: 1400 },
      { label: 'Fri', amount: 1100 },
      { label: 'Sat', amount: 1500 },
    ],
    comparison_series: [
      { label: 'Mon', sales: 3200, expenses: 900 },
      { label: 'Tue', sales: 4100, expenses: 1200 },
      { label: 'Wed', sales: 3800, expenses: 750 },
      { label: 'Thu', sales: 4600, expenses: 1400 },
      { label: 'Fri', sales: 5450, expenses: 1100 },
      { label: 'Sat', sales: 5250, expenses: 1500 },
    ],
  },
  month: {
    kpis: {
      total_sales: 108500,
      total_expenses: 34200,
      customer_receivable: 3650,
      supplier_payable: 7200,
    },
    sales_series: [
      { label: 'Week 1', amount: 24500 },
      { label: 'Week 2', amount: 27800 },
      { label: 'Week 3', amount: 26900 },
      { label: 'Week 4', amount: 29300 },
    ],
    expenses_series: [
      { label: 'Week 1', amount: 8200 },
      { label: 'Week 2', amount: 9100 },
      { label: 'Week 3', amount: 7900 },
      { label: 'Week 4', amount: 9000 },
    ],
    comparison_series: [
      { label: 'Week 1', sales: 24500, expenses: 8200 },
      { label: 'Week 2', sales: 27800, expenses: 9100 },
      { label: 'Week 3', sales: 26900, expenses: 7900 },
      { label: 'Week 4', sales: 29300, expenses: 9000 },
    ],
  },
};

const mockDashboardAdapter = {
  async getSummary({ range = 'week', startDate, endDate } = {}) {
    await new Promise((resolve) => setTimeout(resolve, 300));

    const template =
      MOCK_SUMMARIES_BY_RANGE[range] || MOCK_SUMMARIES_BY_RANGE.week;

    const recent = getMockTransactionsSnapshot({
      range,
      startDate,
      endDate,
    }).slice(0, 5);

    return {
      kpis: { ...template.kpis },
      sales_series: template.sales_series.map((d) => ({ ...d })),
      expenses_series: template.expenses_series.map((d) => ({ ...d })),
      comparison_series: template.comparison_series.map((d) => ({ ...d })),
      recent_transactions: recent,
    };
  },
};

/**
 * Dashboard API service layer ready for GET /api/dashboard/summary.
 * All financial KPI totals and chart series come from the backend/mock adapter.
 */
export const dashboardService = {
  async getSummary({ range = 'week', startDate, endDate } = {}) {
    if (import.meta.env.VITE_ENABLE_BACKEND_DASHBOARD === 'true') {
      const response = await apiClient.get('/dashboard/summary', {
        params: {
          range,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        },
      });
      return response.data;
    }

    return mockDashboardAdapter.getSummary({ range, startDate, endDate });
  },
};

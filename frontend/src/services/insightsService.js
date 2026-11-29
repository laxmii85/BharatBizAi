import apiClient from './apiClient';

/**
 * Isolated mock recommendations matching the backend GET /api/insights contract.
 * UI components never invent recommendations; they render only what this service returns.
 */
const mockInsightsAdapter = {
  async getInsights() {
    await new Promise((resolve) => setTimeout(resolve, 300));

    return {
      items: [
        {
          id: 'ins-1',
          title: 'Follow up on ₹3,650 in pending customer credit',
          description:
            'Two customer accounts (Ramesh Kirana and Suresh Electronics) represent all current pending credit balances.',
          supporting_data: [
            { label: 'Total Customer Credit', value: '₹3,650' },
            { label: 'Accounts with Balance', value: '2 customers' },
            { label: 'Largest Pending Account', value: 'Ramesh Kirana (₹2,450)' },
          ],
          why_it_matters:
            'Collecting pending credit on time keeps cash available for daily inventory restocking without borrowing.',
          suggested_action:
            'Open Digital Khata to review Ramesh Kirana’s ledger and record partial or full payments as they arrive.',
          action_route: '/app/khata',
          action_prompt: 'Who owes me the most?',
        },
        {
          id: 'ins-2',
          title: 'Plan upcoming supplier settlement of ₹7,200',
          description:
            'Patel Wholesale Mart (₹5,400) and Mahavir Packaging (₹1,800) have open supplier balances.',
          supporting_data: [
            { label: 'Total Supplier Payable', value: '₹7,200' },
            { label: 'Primary Supplier', value: 'Patel Wholesale Mart (₹5,400)' },
          ],
          why_it_matters:
            'Scheduling partial payments early helps maintain strong supplier trust and uninterrupted wholesale credit terms.',
          suggested_action:
            'Review supplier ledgers in Suppliers and log bank or UPI payments once made.',
          action_route: '/app/suppliers',
          action_prompt: 'What were my expenses this month?',
        },
        {
          id: 'ins-3',
          title: 'Track fast-moving staples before weekend rush',
          description:
            'Daily counter groceries and cooking oil & sugar make up the majority of recent sales activity.',
          supporting_data: [
            { label: 'This Week Sales', value: '₹26,400' },
            { label: 'Peak Days', value: 'Friday & Saturday' },
          ],
          why_it_matters:
            'Avoiding stockouts on high-demand essentials protects daily walk-in revenue.',
          suggested_action:
            'Check stock levels for oil, sugar, and fast-moving snacks and ask the AI Assistant for weekly trends.',
          action_route: '/app/assistant',
          action_prompt: 'Which products are selling well?',
        },
      ],
    };
  },
};

/**
 * Business Insights API service layer ready for GET /api/insights.
 */
export const insightsService = {
  async getInsights({ language = 'en' } = {}) {
    if (import.meta.env.VITE_ENABLE_BACKEND_INSIGHTS === 'true') {
      const response = await apiClient.get('/insights', {
        params: { language },
      });
      return response.data;
    }

    return mockInsightsAdapter.getInsights({ language });
  },
};

import apiClient from './apiClient';

function formatIsoDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const mockTransactionsDb = [
  {
    id: 'txn-501',
    date: formatIsoDate(0),
    transaction_type: 'sale',
    party: 'Walk-in Customer',
    description: 'Daily counter groceries',
    amount: 2250,
    payment_mode: 'cash',
    status: 'completed',
  },
  {
    id: 'txn-502',
    date: formatIsoDate(0),
    transaction_type: 'credit_sale',
    party: 'Ramesh Kirana',
    description: 'Maal udhaar diya',
    amount: 2000,
    payment_mode: 'credit',
    status: 'pending',
  },
  {
    id: 'txn-503',
    date: formatIsoDate(0),
    transaction_type: 'expense',
    party: 'Local Transport',
    description: 'Tempo delivery charges',
    amount: 850,
    payment_mode: 'upi',
    status: 'completed',
  },
  {
    id: 'txn-504',
    date: formatIsoDate(-2),
    transaction_type: 'customer_payment',
    party: 'Suresh Electronics',
    description: 'Partial UPI payment received',
    amount: 1500,
    payment_mode: 'upi',
    status: 'completed',
  },
  {
    id: 'txn-505',
    date: formatIsoDate(-3),
    transaction_type: 'purchase',
    party: 'Patel Wholesale Mart',
    description: 'Rice & cooking oil restock',
    amount: 5400,
    payment_mode: 'credit',
    status: 'pending',
  },
  {
    id: 'txn-506',
    date: formatIsoDate(-5),
    transaction_type: 'supplier_payment',
    party: 'Mahavir Packaging',
    description: 'Paid for packaging cartons',
    amount: 1800,
    payment_mode: 'bank',
    status: 'completed',
  },
  {
    id: 'txn-507',
    date: formatIsoDate(-12),
    transaction_type: 'sale',
    party: 'Walk-in Customer',
    description: 'Festival dry fruits & snacks',
    amount: 6400,
    payment_mode: 'upi',
    status: 'completed',
  },
];

function matchesDateRange(itemDate, { range, startDate, endDate }) {
  if (!itemDate) return true;
  const today = formatIsoDate(0);

  if (range === 'today') {
    return itemDate === today;
  }
  if (range === 'week') {
    const weekStart = formatIsoDate(-7);
    return itemDate >= weekStart && itemDate <= today;
  }
  if (range === 'month') {
    const monthStart = formatIsoDate(-30);
    return itemDate >= monthStart && itemDate <= today;
  }
  if (range === 'custom') {
    if (startDate && itemDate < startDate) return false;
    if (endDate && itemDate > endDate) return false;
  }
  return true;
}

export function getMockTransactionsSnapshot({
  search = '',
  type = 'all',
  range = 'month',
  startDate = '',
  endDate = '',
} = {}) {
  const q = search.trim().toLowerCase();

  return mockTransactionsDb
    .filter((item) => (type && type !== 'all' ? item.transaction_type === type : true))
    .filter((item) => matchesDateRange(item.date, { range, startDate, endDate }))
    .filter((item) => {
      if (!q) return true;
      return (
        (item.party || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.id || '').toLowerCase().includes(q)
      );
    })
    .map((item) => ({ ...item }));
}

const mockTransactionsAdapter = {
  async getTransactions(params = {}) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      items: getMockTransactionsSnapshot(params),
    };
  },

  async createTransaction({
    transaction_type,
    party,
    amount,
    date,
    payment_mode,
    description,
  }) {
    await new Promise((resolve) => setTimeout(resolve, 350));

    const created = {
      id: `txn-${Date.now()}`,
      date: date || formatIsoDate(0),
      transaction_type,
      party: (party || '').trim() || 'Walk-in',
      description: (description || '').trim() || transaction_type,
      amount: Number(amount),
      payment_mode: payment_mode || 'cash',
      status:
        transaction_type === 'credit_sale' || payment_mode === 'credit'
          ? 'pending'
          : 'completed',
    };

    mockTransactionsDb.unshift(created);
    return { ...created };
  },
};

/**
 * Transactions API service layer ready for GET /api/transactions and POST /api/transactions.
 */
export const transactionsService = {
  async getTransactions({
    search = '',
    type = 'all',
    range = 'month',
    startDate = '',
    endDate = '',
  } = {}) {
    if (import.meta.env.VITE_ENABLE_BACKEND_TRANSACTIONS === 'true') {
      const response = await apiClient.get('/transactions', {
        params: {
          search: search || undefined,
          type: type !== 'all' ? type : undefined,
          range,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        },
      });
      return Array.isArray(response.data) ? { items: response.data } : response.data;
    }

    return mockTransactionsAdapter.getTransactions({
      search,
      type,
      range,
      startDate,
      endDate,
    });
  },

  async createTransaction(payload) {
    if (import.meta.env.VITE_ENABLE_BACKEND_TRANSACTIONS === 'true') {
      const response = await apiClient.post('/transactions', {
        ...payload,
        amount: Number(payload.amount),
      });
      return response.data;
    }

    return mockTransactionsAdapter.createTransaction(payload);
  },
};

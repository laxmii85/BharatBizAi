import apiClient from './apiClient';

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * In-memory mock store matching FastAPI Khata responses.
 * All balances and running balances are returned by this service layer,
 * never computed independently in UI components.
 */
const mockPartiesDb = [
  {
    id: 'cust-1',
    party_type: 'customer',
    name: 'Ramesh Kirana',
    phone: '9876543210',
    notes: 'Regular weekly grocery buyer',
    outstanding_balance: 2450,
    primary_transaction_id: 'txn-101',
  },
  {
    id: 'cust-2',
    party_type: 'customer',
    name: 'Suresh Electronics',
    phone: '9825011223',
    notes: 'Pays via UPI on Fridays',
    outstanding_balance: 1200,
    primary_transaction_id: 'txn-102',
  },
  {
    id: 'cust-3',
    party_type: 'customer',
    name: 'Anita Traders',
    phone: '9724099887',
    notes: '',
    outstanding_balance: 0,
    primary_transaction_id: 'txn-103',
  },
  {
    id: 'supp-1',
    party_type: 'supplier',
    name: 'Patel Wholesale Mart',
    phone: '9898123456',
    notes: 'Rice, oil, and flour distributor',
    outstanding_balance: 5400,
    primary_transaction_id: 'txn-201',
  },
  {
    id: 'supp-2',
    party_type: 'supplier',
    name: 'Mahavir Packaging',
    phone: '9909088776',
    notes: 'Carry bags and cartons',
    outstanding_balance: 1800,
    primary_transaction_id: 'txn-202',
  },
];

const mockLedgersDb = {
  'cust-1': [
    {
      id: 'led-1',
      transaction_id: 'txn-100',
      date: '2026-11-20',
      description: 'Cooking oil & sugar stock',
      debit: 1500,
      credit: 0,
      running_balance: 1500,
      payment_mode: 'credit',
    },
    {
      id: 'led-2',
      transaction_id: 'txn-100',
      date: '2026-11-24',
      description: 'Partial payment received',
      debit: 0,
      credit: 1050,
      running_balance: 450,
      payment_mode: 'upi',
    },
    {
      id: 'led-3',
      transaction_id: 'txn-101',
      date: '2026-11-28',
      description: 'Maal udhaar diya',
      debit: 2000,
      credit: 0,
      running_balance: 2450,
      payment_mode: 'credit',
    },
  ],
  'cust-2': [
    {
      id: 'led-4',
      transaction_id: 'txn-102',
      date: '2026-11-25',
      description: 'Bulk items billed',
      debit: 1200,
      credit: 0,
      running_balance: 1200,
      payment_mode: 'credit',
    },
  ],
  'cust-3': [
    {
      id: 'led-5',
      transaction_id: 'txn-103',
      date: '2026-11-21',
      description: 'Monthly supply',
      debit: 900,
      credit: 0,
      running_balance: 900,
      payment_mode: 'credit',
    },
    {
      id: 'led-6',
      transaction_id: 'txn-103',
      date: '2026-11-22',
      description: 'Full payment received',
      debit: 0,
      credit: 900,
      running_balance: 0,
      payment_mode: 'cash',
    },
  ],
  'supp-1': [
    {
      id: 'led-7',
      transaction_id: 'txn-201',
      date: '2026-11-23',
      description: 'Wholesale grain & oil order',
      debit: 0,
      credit: 7400,
      running_balance: 7400,
      payment_mode: 'credit',
    },
    {
      id: 'led-8',
      transaction_id: 'txn-201',
      date: '2026-11-26',
      description: 'Partial payment made',
      debit: 2000,
      credit: 0,
      running_balance: 5400,
      payment_mode: 'bank',
    },
  ],
  'supp-2': [
    {
      id: 'led-9',
      transaction_id: 'txn-202',
      date: '2026-11-27',
      description: 'Packaging boxes',
      debit: 0,
      credit: 1800,
      running_balance: 1800,
      payment_mode: 'credit',
    },
  ],
};

function buildMockSummary() {
  const customers = mockPartiesDb.filter((p) => p.party_type === 'customer');
  const suppliers = mockPartiesDb.filter((p) => p.party_type === 'supplier');

  return {
    total_customer_receivable: customers.reduce(
      (sum, item) => sum + Number(item.outstanding_balance || 0),
      0
    ),
    total_supplier_payable: suppliers.reduce(
      (sum, item) => sum + Number(item.outstanding_balance || 0),
      0
    ),
    customer_count: customers.length,
    supplier_count: suppliers.length,
  };
}

const mockKhataAdapter = {
  async getParties({ type, search = '' } = {}) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const q = search.trim().toLowerCase();

    const items = mockPartiesDb
      .filter((party) => (!type ? true : party.party_type === type))
      .filter((party) => {
        if (!q) return true;
        return (
          party.name.toLowerCase().includes(q) ||
          (party.phone || '').toLowerCase().includes(q) ||
          (party.notes || '').toLowerCase().includes(q)
        );
      })
      .map((p) => ({ ...p }));

    return {
      items,
      summary: buildMockSummary(),
    };
  },

  async createParty({ party_type, name, phone, notes }) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const id = `${party_type === 'supplier' ? 'supp' : 'cust'}-${Date.now()}`;
    const created = {
      id,
      party_type,
      name: name.trim(),
      phone: (phone || '').trim(),
      notes: (notes || '').trim(),
      outstanding_balance: 0,
      primary_transaction_id: `txn-${Date.now()}`,
    };
    mockPartiesDb.unshift(created);
    mockLedgersDb[id] = [];
    return { ...created };
  },

  async getPartyLedger(partyId) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const party = mockPartiesDb.find((p) => p.id === partyId);
    if (!party) {
      const notFound = new Error('PARTY_NOT_FOUND');
      notFound.code = 'PARTY_NOT_FOUND';
      throw notFound;
    }

    return {
      party: { ...party },
      entries: [...(mockLedgersDb[partyId] || [])],
    };
  },

  async recordPayment({
    transactionId,
    partyId,
    amount,
    date,
    paymentMode,
    description,
  }) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const party = mockPartiesDb.find((p) => p.id === partyId);
    if (!party) {
      const notFound = new Error('PARTY_NOT_FOUND');
      notFound.code = 'PARTY_NOT_FOUND';
      throw notFound;
    }

    const numericAmount = Number(amount);
    const nextBalance = Math.max(
      0,
      Number(party.outstanding_balance || 0) - numericAmount
    );
    party.outstanding_balance = nextBalance;

    const isCustomer = party.party_type === 'customer';
    const newEntry = {
      id: `led-${Date.now()}`,
      transaction_id: transactionId || party.primary_transaction_id || party.id,
      date: date || getTodayIsoDate(),
      description:
        (description || '').trim() ||
        (isCustomer ? 'Payment received' : 'Payment made'),
      debit: isCustomer ? 0 : numericAmount,
      credit: isCustomer ? numericAmount : 0,
      running_balance: nextBalance,
      payment_mode: paymentMode || 'cash',
    };

    if (!mockLedgersDb[partyId]) {
      mockLedgersDb[partyId] = [];
    }
    mockLedgersDb[partyId].push(newEntry);

    return {
      status: 'recorded',
      payment: newEntry,
      party: { ...party },
    };
  },
};

/**
 * Digital Khata API service layer ready for FastAPI endpoints:
 * - GET /api/parties
 * - POST /api/parties
 * - GET /api/parties/{id}/ledger
 * - POST /api/transactions/{id}/payments
 */
export const khataService = {
  async getParties(params = {}) {
    if (import.meta.env.VITE_ENABLE_BACKEND_KHATA === 'true') {
      // Fetch all parties so summary cards always reflect both Customers and Suppliers
      const response = await apiClient.get('/parties', {
        params: params?.search ? { search: params.search } : undefined,
      });
      const data = response.data;
      if (Array.isArray(data)) {
        const totalCust = data
          .filter((p) => p.party_type === 'customer' || p.party_type === 'both')
          .reduce((acc, p) => acc + Number(p.outstanding_balance || 0), 0);
        const totalSupp = data
          .filter((p) => p.party_type === 'supplier')
          .reduce((acc, p) => acc + Number(p.outstanding_balance || 0), 0);
        const custCount = data.filter((p) => p.party_type === 'customer' || p.party_type === 'both').length;
        const suppCount = data.filter((p) => p.party_type === 'supplier' || p.party_type === 'both').length;

        const filteredItems = params?.type
          ? data.filter((p) => p.party_type === params.type || p.party_type === 'both')
          : data;

        return {
          items: filteredItems,
          summary: {
            total_customer_receivable: totalCust,
            total_supplier_payable: totalSupp,
            customer_count: custCount,
            supplier_count: suppCount,
          },
        };
      }
      return data;
    }
    return mockKhataAdapter.getParties(params);
  },

  async createParty(payload) {
    if (import.meta.env.VITE_ENABLE_BACKEND_KHATA === 'true') {
      const response = await apiClient.post('/parties', payload);
      return response.data;
    }
    return mockKhataAdapter.createParty(payload);
  },

  async getPartyLedger(partyId) {
    if (import.meta.env.VITE_ENABLE_BACKEND_KHATA === 'true') {
      const response = await apiClient.get(`/parties/${partyId}/ledger`);
      const data = response.data || {};
      if (typeof data.party === 'string') {
        return {
          ...data,
          party: {
            id: partyId,
            name: data.party,
            outstanding_balance: data.outstanding_balance ?? 0,
          },
        };
      }
      return data;
    }
    return mockKhataAdapter.getPartyLedger(partyId);
  },

  async recordPayment({
    transactionId,
    partyId,
    amount,
    date,
    paymentMode,
    description,
  }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_KHATA === 'true') {
      const targetTxnId = transactionId || partyId;
      const response = await apiClient.post(
        `/transactions/${targetTxnId}/payments`,
        {
          party_id: partyId,
          amount: Number(amount),
          date,
          payment_mode: paymentMode,
          description,
        }
      );
      return response.data;
    }
    return mockKhataAdapter.recordPayment({
      transactionId,
      partyId,
      amount,
      date,
      paymentMode,
      description,
    });
  },
};

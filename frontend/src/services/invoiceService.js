import apiClient from './apiClient';

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const mockInvoicesDb = [
  {
    id: 'inv-1001',
    invoice_number: 'INV-2026-001',
    date: '2026-11-27',
    customer_name: 'Ramesh Kirana',
    customer_phone: '9876543210',
    status: 'issued',
    items: [
      {
        name: 'Refined Cooking Oil (15L)',
        quantity: 2,
        unit_price: 1850,
        tax_rate: 5,
        line_total: 3885,
      },
      {
        name: 'Basmati Rice (25kg)',
        quantity: 1,
        unit_price: 2100,
        tax_rate: 0,
        line_total: 2100,
      },
    ],
    subtotal: 5800,
    tax_amount: 185,
    total: 5985,
  },
  {
    id: 'inv-1002',
    invoice_number: 'INV-2026-002',
    date: '2026-11-28',
    customer_name: 'Suresh Electronics',
    customer_phone: '9825011223',
    status: 'paid',
    items: [
      {
        name: 'LED Bulbs Pack',
        quantity: 10,
        unit_price: 120,
        tax_rate: 12,
        line_total: 1344,
      },
    ],
    subtotal: 1200,
    tax_amount: 144,
    total: 1344,
  },
];

function computeBackendStyleTotals(items = []) {
  let subtotal = 0;
  let taxAmount = 0;
  const computedItems = items.map((item) => {
    const qty = Number(item.quantity || 0);
    const price = Number(item.unit_price || 0);
    const taxRate = Number(item.tax_rate || 0);
    const base = qty * price;
    const itemTax = Math.round((base * taxRate) / 100);
    subtotal += base;
    taxAmount += itemTax;
    return {
      ...item,
      quantity: qty,
      unit_price: price,
      tax_rate: taxRate,
      line_total: base + itemTax,
    };
  });

  return {
    items: computedItems,
    subtotal,
    tax_amount: taxAmount,
    total: subtotal + taxAmount,
  };
}

const mockInvoiceAdapter = {
  async listInvoices() {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      items: mockInvoicesDb.map((inv) => ({ ...inv })),
    };
  },

  async calculateInvoice({ items }) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return computeBackendStyleTotals(items);
  },

  async createInvoice({ customer_name, customer_phone, date, items }) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const totals = computeBackendStyleTotals(items);
    const nextNum = String(mockInvoicesDb.length + 1).padStart(3, '0');
    const created = {
      id: `inv-${Date.now()}`,
      invoice_number: `INV-2026-${nextNum}`,
      date: date || getTodayIsoDate(),
      customer_name: customer_name.trim(),
      customer_phone: (customer_phone || '').trim(),
      status: 'issued',
      ...totals,
    };
    mockInvoicesDb.unshift(created);
    return { ...created };
  },
};

/**
 * Invoice API service layer ready for GET /api/invoices,
 * POST /api/invoices/calculate, and POST /api/invoices.
 */
export const invoiceService = {
  async listInvoices() {
    if (import.meta.env.VITE_ENABLE_BACKEND_INVOICES === 'true') {
      const response = await apiClient.get('/invoices');
      return response.data;
    }
    return mockInvoiceAdapter.listInvoices();
  },

  async calculateInvoice(payload) {
    if (import.meta.env.VITE_ENABLE_BACKEND_INVOICES === 'true') {
      const response = await apiClient.post('/invoices/calculate', payload);
      return response.data;
    }
    return mockInvoiceAdapter.calculateInvoice(payload);
  },

  async createInvoice(payload) {
    if (import.meta.env.VITE_ENABLE_BACKEND_INVOICES === 'true') {
      const response = await apiClient.post('/invoices', payload);
      return response.data;
    }
    return mockInvoiceAdapter.createInvoice(payload);
  },
};

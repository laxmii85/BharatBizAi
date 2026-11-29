import apiClient from './apiClient';

const VALID_TRANSACTION_TYPES = [
  'sale',
  'credit_given',
  'expense',
  'payment_received',
  'payment_made',
];

const VALID_PAYMENT_MODES = ['cash', 'upi', 'bank', 'credit', ''];

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Heuristic detector for whether a user input expresses a transaction entry intent
 * rather than an informational question.
 */
export function isTransactionIntent(text) {
  const normalized = (text || '').trim().toLowerCase();
  if (!normalized) return false;

  // Informational questions go to the general assistant Q&A endpoint
  const isQuestion =
    normalized.endsWith('?') ||
    normalized.includes('kitni') ||
    normalized.includes('batao') ||
    normalized.includes('baaki hai') ||
    normalized.includes('how ') ||
    normalized.includes('which ') ||
    normalized.includes('kaise') ||
    normalized.includes('ketlu') ||
    normalized.includes('kya ');

  if (isQuestion) return false;

  const transactionKeywords = [
    'udhaar',
    'udhar',
    'maal',
    'diya',
    'liya',
    'mila',
    'bheja',
    'sale',
    'sold',
    'expense',
    'kharcha',
    'kharch',
    'spent',
    'paid',
    'payment',
    'received',
    'record',
    'add a sale',
    'add sale',
    'add customer',
    'rupaye',
    'rupees',
    'rs',
    '₹',
  ];

  return transactionKeywords.some((kw) => normalized.includes(kw));
}

function validateParsedDraftShape(draft) {
  if (!draft || typeof draft !== 'object' || !draft.draft_id) {
    const err = new Error('INVALID_DRAFT');
    err.code = 'INVALID_DRAFT';
    throw err;
  }
  return draft;
}

/**
 * Isolated mock parser and transaction save adapter until backend endpoints are ready.
 */
const mockDraftAdapter = {
  async parse({ transcript, language }) {
    await new Promise((resolve) => setTimeout(resolve, 450));

    const raw = (transcript || '').trim();
    const lower = raw.toLowerCase();

    if (!raw || lower === 'invalid draft') {
      const err = new Error('INVALID_DRAFT');
      err.code = 'INVALID_DRAFT';
      throw err;
    }

    // Extract first numeric amount
    const amountMatch = raw.match(/(?:₹|rs\.?\s*)?(\d+(?:,\d+)*(?:\.\d+)?)/i);
    const parsedAmount = amountMatch
      ? Number(amountMatch[1].replace(/,/g, ''))
      : null;

    // Detect transaction type
    let transactionType = '';
    if (lower.includes('udhaar') || lower.includes('udhar') || lower.includes('credit')) {
      transactionType =
        lower.includes('liya') || lower.includes('from')
          ? 'payment_made'
          : 'credit_given';
    } else if (
      lower.includes('payment') &&
      (lower.includes('received') || lower.includes('mila') || lower.includes('aaya'))
    ) {
      transactionType = 'payment_received';
    } else if (lower.includes('payment') || lower.includes('paid')) {
      transactionType = 'payment_made';
    } else if (
      lower.includes('expense') ||
      lower.includes('kharcha') ||
      lower.includes('kharch') ||
      lower.includes('spent')
    ) {
      transactionType = 'expense';
    } else if (lower.includes('sale') || lower.includes('sold') || lower.includes('becha')) {
      transactionType = 'sale';
    }

    // Detect payment mode
    let paymentMode = '';
    if (lower.includes('upi') || lower.includes('gpay') || lower.includes('phonepe')) {
      paymentMode = 'upi';
    } else if (lower.includes('bank') || lower.includes('transfer') || lower.includes('neft')) {
      paymentMode = 'bank';
    } else if (lower.includes('cash') || lower.includes('nagad')) {
      paymentMode = 'cash';
    } else if (transactionType === 'credit_given') {
      paymentMode = 'credit';
    } else if (transactionType === 'sale' || transactionType === 'expense') {
      paymentMode = 'cash';
    }

    // Extract party name from common Hindi/English patterns
    let party = null;
    const koMatch = raw.match(/^([A-Za-z\u0900-\u097F\u0A80-\u0AFF]+)\s+(?:ko|ke|ne|se)\b/i);
    const prepMatch = raw.match(/\b(?:to|from|for)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
    if (koMatch?.[1]) {
      party = koMatch[1].trim();
    } else if (prepMatch?.[1]) {
      party = prepMatch[1].trim();
    }

    // Ignore generic filler words captured as party
    if (party && ['a', 'an', 'the', 'my', 'shop', 'business'].includes(party.toLowerCase())) {
      party = null;
    }

    // Build concise description
    let description = raw;
    if (lower.includes('maal udhaar')) {
      description = 'Maal udhaar';
    } else if (transactionType === 'expense' && lower.includes('supplies')) {
      description = 'Shop supplies';
    }

    const missingFields = [];
    if (!transactionType) missingFields.push('transaction_type');
    if (!party) missingFields.push('party');
    if (!parsedAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      missingFields.push('amount');
    }

    const knownDemoParties = ['ramesh', 'suresh', 'mahesh', 'anita', 'priya'];
    const isUnknownParty =
      Boolean(party) && !knownDemoParties.includes(party.toLowerCase());

    return {
      draft_id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      intent: 'record_transaction',
      transaction_type: transactionType,
      party: party || '',
      amount: parsedAmount,
      description,
      date: getTodayIsoDate(),
      payment_mode: paymentMode,
      status: missingFields.length > 0 ? 'needs_clarification' : 'pending_confirmation',
      missing_fields: missingFields,
      is_unknown_party: isUnknownParty,
      original_transcript: raw,
      language,
    };
  },

  async save({ draft }) {
    await new Promise((resolve) => setTimeout(resolve, 450));

    return {
      saved: true,
      transaction_id: `txn-${Date.now()}`,
      draft_id: draft.draft_id,
      status: 'saved',
    };
  },
};

/**
 * Transaction draft parsing & confirmation API service.
 * Ready for POST /api/voice/parse and POST /api/transactions.
 */
export const transactionDraftService = {
  isTransactionIntent,

  async parseTranscript({ transcript, language = 'en' }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_TRANSACTIONS === 'true') {
      const response = await apiClient.post('/voice/parse', {
        transcript,
        language,
      });
      const parsed = validateParsedDraftShape(response.data);
      return {
        ...parsed,
        transaction_type: ({cash_sale:'sale', credit_sale:'credit_given', cash_purchase:'purchase', credit_purchase:'purchase', sales_return:'sale', purchase_return:'purchase'})[parsed.transaction_type] || (VALID_TRANSACTION_TYPES.includes(parsed.transaction_type) ? parsed.transaction_type : ''),
        payment_mode: VALID_PAYMENT_MODES.includes(parsed.payment_mode)
          ? parsed.payment_mode
          : '',
        original_transcript: parsed.original_transcript || transcript,
      };
    }

    return mockDraftAdapter.parse({ transcript, language });
  },

  async saveTransaction({ draft }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_TRANSACTIONS === 'true') {
      if (draft.draft_id && /^\d+$/.test(String(draft.draft_id))) {
        const response = await apiClient.post(`/voice/drafts/${draft.draft_id}/confirm`);
        return response.data;
      }
      const typeMap = { sale: 'cash_sale', credit_given: 'credit_sale', purchase: 'cash_purchase', payment_received: 'customer_payment', payment_made: 'supplier_payment' };
      const response = await apiClient.post('/transactions', {
        transaction_type: typeMap[draft.transaction_type] || draft.transaction_type,
        amount: Number(draft.amount), description: draft.description || draft.original_transcript || '',
        transaction_date: draft.date || new Date().toISOString().slice(0,10),
      });
      return response.data;
    }

    return mockDraftAdapter.save({ draft });
  },
};

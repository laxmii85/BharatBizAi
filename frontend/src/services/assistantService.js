import apiClient from './apiClient';

/**
 * Isolated mock AI business advisor adapter until POST /api/ai/query is connected.
 * Returns grounded-shape responses (text, optional KPIs, tables, charts, evidence, follow-ups)
 * and enforces guest privacy without exposing private business records.
 */
const mockAdvisorAdapter = {
  async query({ query, language, isGuest, businessContext, attachmentName }) {
    await new Promise((resolve) => setTimeout(resolve, 450));

    const text = (query || '').trim().toLowerCase();
    const shopName = businessContext?.business_name || null;

    const attachmentPrefix = attachmentName
      ? `[Attachment noted: ${attachmentName}] `
      : '';

    if (!text || text.length < 3 || text === '???' || text === 'asdf') {
      return {
        status: 'unclear_question',
        answer:
          language === 'hi'
            ? 'आपका सवाल पूरी तरह समझ नहीं आया। कृपया बिक्री, खर्च, या ग्राहक बकाया के बारे में थोड़ा स्पष्ट पूछें।'
            : language === 'gu'
              ? 'તમારો સવાલ પૂરો સમજાયો નહીં. કૃપા કરીને વેચાણ, ખર્ચ કે ગ્રાહક બાકી વિશે થોડું સ્પષ્ટ પૂછો.'
              : 'I could not clearly understand that question. Could you rephrase it — for example, ask about today’s sales, monthly expenses, or customer balances?',
        follow_ups: [
          'How much did I sell today?',
          'What were my expenses this month?',
          'How can I improve my business?',
        ],
      };
    }

    const asksPrivateBusinessData =
      text.includes('sell today') ||
      text.includes('sold today') ||
      text.includes('kitni sale') ||
      text.includes('owes me') ||
      text.includes('baaki hai') ||
      text.includes('my expenses') ||
      text.includes('ka kharcha') ||
      text.includes('selling well') ||
      text.includes('top products');

    if (isGuest && asksPrivateBusinessData) {
      return {
        status: 'guest_restricted',
        answer:
          language === 'hi'
            ? 'आपके निजी व्यापार, बिक्री और ग्राहकों के रिकॉर्ड केवल रजिस्टर्ड खाते में सुरक्षित रहते हैं। अपनी दुकान का लाइव हिसाब पूछने के लिए मोबाइल नंबर से रजिस्टर करें।'
            : language === 'gu'
              ? 'તમારા ખાનગી વેપાર, વેચાણ અને ગ્રાહકોના રેકોર્ડ ફક્ત રજિસ્ટર્ડ ખાતામાં જ સુરક્ષિત રહે છે. તમારી દુકાનનો લાઇવ હિસાબ પૂછવા મોબાઈલ નંબરથી રજિસ્ટર કરો.'
              : 'Private shop sales, expense totals, and customer balances are only available in a registered account. Register with your mobile number to ask questions grounded in your business records.',
        requires_registration: true,
        follow_ups: ['How can I improve my business?'],
      };
    }

    // 1. Today's sales
    if (
      text.includes('sell today') ||
      text.includes('sold today') ||
      text.includes('kitni sale')
    ) {
      return {
        status: 'ok',
        answer: `${attachmentPrefix}Today${shopName ? ` at ${shopName}` : ''}, demo recorded sales stand at ₹4,250 across 2 entries (₹2,250 cash/counter and ₹2,000 credit).`,
        kpis: [
          { label: 'Today Sales', value: '₹4,250' },
          { label: 'Cash Sales', value: '₹2,250' },
          { label: 'Credit Sales', value: '₹2,000' },
        ],
        evidence: [
          { label: 'Source', detail: 'Transactions recorded for today (Demo dataset)' },
        ],
        follow_ups: [
          'Who owes me the most?',
          'What were my expenses this month?',
        ],
      };
    }

    // 2. Who owes me the most?
    if (text.includes('owes me') || text.includes('baaki hai')) {
      return {
        status: 'ok',
        answer: `${attachmentPrefix}Based on demo Khata records, Ramesh Kirana currently has the highest pending balance at ₹2,450, followed by Suresh Electronics at ₹1,200.`,
        table: {
          columns: ['Customer', 'Pending Balance', 'Last Note'],
          rows: [
            ['Ramesh Kirana', '₹2,450', 'Maal udhaar diya'],
            ['Suresh Electronics', '₹1,200', 'Bulk items billed'],
          ],
        },
        evidence: [
          { label: 'Source', detail: 'Customer Khata balances (Demo dataset)' },
        ],
        follow_ups: [
          'How much did I sell today?',
          'How can I improve my business?',
        ],
      };
    }

    // 3. Monthly expenses
    if (
      text.includes('my expenses') ||
      text.includes('expenses this month') ||
      text.includes('ka kharcha')
    ) {
      return {
        status: 'ok',
        answer: `${attachmentPrefix}This month’s demo expenses total ₹34,200 across stock purchases, transport, and shop utilities.`,
        kpis: [
          { label: 'Month Expenses', value: '₹34,200' },
          { label: 'Today Expenses', value: '₹850' },
        ],
        chart: {
          title: 'Weekly Expense Breakdown',
          data: [
            { label: 'Week 1', value: 8200 },
            { label: 'Week 2', value: 9100 },
            { label: 'Week 3', value: 7900 },
            { label: 'Week 4', value: 9000 },
          ],
        },
        evidence: [
          { label: 'Source', detail: 'Monthly expense summary (Demo dataset)' },
        ],
        follow_ups: ['How much did I sell today?', 'Which products are selling well?'],
      };
    }

    // 4. Products selling well
    if (text.includes('selling well') || text.includes('products')) {
      return {
        status: 'ok',
        answer: `${attachmentPrefix}Your fastest-moving categories in the demo records are Cooking Oil & Sugar, Daily Counter Groceries, and Festival Snacks.`,
        table: {
          columns: ['Item / Group', 'Trend', 'Notes'],
          rows: [
            ['Daily Counter Groceries', 'High', 'Consistent daily walk-in demand'],
            ['Cooking Oil & Sugar', 'Steady', 'Repeat credit & cash orders'],
            ['Festival Snacks', 'Growing', 'Strong UPI basket size'],
          ],
        },
        evidence: [
          { label: 'Source', detail: 'Recent sales descriptions (Demo dataset)' },
        ],
        follow_ups: ['How can I improve my business?', 'Who owes me the most?'],
      };
    }

    // 5. General improvement / business growth advice (also works for Guests!)
    if (text.includes('improve') || text.includes('grow') || text.includes('बढ़ा') || text.includes('વધાર')) {
      return {
        status: 'ok',
        answer: `${attachmentPrefix}Three practical ways to strengthen daily cash flow${
          shopName && !isGuest ? ` for ${shopName}` : ''
        }:\n1. Send polite weekly payment reminders to customers with pending Khata balances.\n2. Keep fast-moving staples well stocked before weekend demand.\n3. Review weekly delivery and packaging expenses to spot savings.`,
        follow_ups: isGuest
          ? ['How does Khata tracking work?']
          : ['Who owes me the most?', 'What were my expenses this month?'],
      };
    }

    // 6. Khata / Schemes general help
    if (text.includes('khata') || text.includes('scheme') || text.includes('invoice')) {
      return {
        status: 'ok',
        answer: `${attachmentPrefix}BharatBiz AI helps you record sales, track customer credit in Digital Khata, monitor expenses on the Dashboard, and explore business advice in simple language.${
          isGuest ? ' (Guest mode — register anytime to save records.)' : ''
        }`,
        follow_ups: ['How can I improve my business?'],
      };
    }

    // Default grounded fallback notice when no matching live data exists
    return {
      status: isGuest ? 'ok' : 'no_data',
      answer: isGuest
        ? `${attachmentPrefix}I received "${query}". In Guest Mode, I can answer general business questions. Register with your mobile number to query your live business records.`
        : `${attachmentPrefix}I do not have enough recorded business data to answer "${query}" accurately yet. Try recording a few sales or expenses, or pick one of the suggested questions below.`,
      follow_ups: isGuest
        ? ['How can I improve my business?']
        : ['How much did I sell today?', 'Who owes me the most?'],
    };
  },
};

function mapHttpAdvisorError(err) {
  const status = err?.response?.status;
  if (status === 401 || status === 403) {
    const authErr = new Error('UNAUTHORIZED');
    authErr.code = 'UNAUTHORIZED';
    throw authErr;
  }
  if (status === 400 || status === 422) {
    const unclearErr = new Error('UNCLEAR_QUESTION');
    unclearErr.code = 'UNCLEAR_QUESTION';
    throw unclearErr;
  }
  throw err;
}

/**
 * AI Business Advisor service layer ready for POST /api/ai/query.
 */
export const assistantService = {
  async sendQuery({
    query,
    conversationId,
    language,
    isGuest,
    businessContext = null,
    attachmentName = null,
  }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_AI === 'true') {
      try {
        const response = await apiClient.post('/ai/query', {
          question: query,
          query,
          conversation_id: conversationId,
          language,
          is_guest: isGuest,
          business_context: isGuest ? null : businessContext,
        });

        const data = response.data || {};
        return {
          status: data.status || 'ok',
          answer: data.answer || data.reply || '',
          language: data.language || language,
          kpis: Array.isArray(data.kpis) ? data.kpis : null,
          table: data.table || null,
          chart: data.chart || null,
          evidence: Array.isArray(data.evidence) ? data.evidence : null,
          follow_ups: Array.isArray(data.follow_ups) ? data.follow_ups : null,
          requires_registration: Boolean(data.requires_registration),
        };
      } catch (err) {
        mapHttpAdvisorError(err);
      }
    }

    return mockAdvisorAdapter.query({
      query,
      conversationId,
      language,
      isGuest,
      businessContext,
      attachmentName,
    });
  },
};

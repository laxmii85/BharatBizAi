import {
  BarChart3,
  BookOpen,
  FileText,
  Package,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';

const CAPABILITY_CARDS = [
  {
    id: 'analysis',
    icon: BarChart3,
    title: {
      en: 'Business Analysis',
      hi: 'व्यापार विश्लेषण',
      gu: 'વ્યાપાર વિશ્લેષણ',
    },
    desc: {
      en: 'Sales, expenses & profit trends',
      hi: 'बिक्री, खर्च और मुनाफे का हिसाब',
      gu: 'વેચાણ, ખર્ચ અને નફાનો અંદાજ',
    },
    prompt: {
      en: 'What are my sales, expenses, and estimated margin this month?',
      hi: 'इस महीने मेरी कुल बिक्री, खर्च और मुनाफा कितना है?',
      gu: 'આ મહિને મારું કુલ વેચાણ, ખર્ચ અને નફો કેટલો છે?',
    },
  },
  {
    id: 'khata',
    icon: BookOpen,
    title: {
      en: 'Khata & Payments',
      hi: 'खाता और भुगतान',
      gu: 'ખાતું અને ચુકવણી',
    },
    desc: {
      en: 'Customer credit & supplier dues',
      hi: 'ग्राहक उधार और सप्लायर बकाया',
      gu: 'ગ્રાહક ઉધાર અને સપ્લાયર બાકી',
    },
    prompt: {
      en: 'Which customers have pending payments right now?',
      hi: 'मेरे सभी ग्राहकों का कुल बकाया कितना है?',
      gu: 'મારા કયા ગ્રાહકોના પૈસા બાકી છે?',
    },
  },
  {
    id: 'growth',
    icon: TrendingUp,
    title: {
      en: 'Growth Advisor',
      hi: 'ग्रोथ एडवाइज़र',
      gu: 'ગ્રોથ એડવાઇઝર',
    },
    desc: {
      en: 'Data-backed recommendations',
      hi: 'डेटा आधारित व्यापार सुझाव',
      gu: 'ડેટા આધારિત વ્યાપાર સૂચનો',
    },
    prompt: {
      en: 'Give me business recommendations based on my records.',
      hi: 'मेरे व्यापार को बढ़ाने के लिए सुझाव दें।',
      gu: 'મારા વ્યાપારને આગળ વધારવા માટે સૂચનો આપો.',
    },
  },
  {
    id: 'gst',
    icon: Receipt,
    title: {
      en: 'GST & Invoices',
      hi: 'GST और इनवॉइस',
      gu: 'GST અને ઇન્વૉઇસ',
    },
    desc: {
      en: 'GST math, bills & compliance',
      hi: 'GST गणना और पक्का बिल',
      gu: 'GST ગણતરી અને બિલિંગ',
    },
    prompt: {
      en: 'Calculate 18% GST on ₹10,000 and explain how to make a GST invoice.',
      hi: '₹10,000 पर 18% GST कितना होगा और GST बिल कैसे बनाएं?',
      gu: '₹10,000 પર 18% GST કેટલો થશે અને GST બિલ કેવી રીતે બનાવવું?',
    },
  },
  {
    id: 'inventory',
    icon: Package,
    title: {
      en: 'Inventory Management',
      hi: 'इन्वेंटरी और स्टॉक',
      gu: 'ઇન્વેન્ટરી અને સ્ટોક',
    },
    desc: {
      en: 'Low stock & product demand',
      hi: 'कम स्टॉक और तेज़ बिकने वाले सामान',
      gu: 'ઓછો સ્ટોક અને વધુ વેચાતી વસ્તુઓ',
    },
    prompt: {
      en: 'Which products are low on stock or selling fastest?',
      hi: 'कौन-से products का stock कम है और कौन-सा ज्यादा बिक रहा है?',
      gu: 'કઈ વસ્તુઓનો સ્ટોક ઓછો છે અને કઈ વધુ વેચાઈ રહી છે?',
    },
  },
  {
    id: 'reports',
    icon: FileText,
    title: {
      en: 'Business Reports',
      hi: 'व्यापार रिपोर्ट',
      gu: 'વ્યાપાર રિપોર્ટ',
    },
    desc: {
      en: 'Monthly summaries & CSV export',
      hi: 'मासिक रिपोर्ट और CSV डाउनलोड',
      gu: 'માસિક રિપોર્ટ અને CSV ડાઉનલોડ',
    },
    prompt: {
      en: 'Generate my monthly business report.',
      hi: 'मेरी इस महीने की business report बनाओ।',
      gu: 'મારો આ મહિનાનો business report બનાવો.',
    },
  },
];

/**
 * Six functional Business Capability Cards for the Digital Business Manager home.
 */
export function BusinessCapabilityCards({ onSelectPrompt, disabled = false }) {
  const { language } = useTranslation();
  const lang = language === 'hi' || language === 'gu' ? language : 'en';

  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {CAPABILITY_CARDS.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectPrompt?.(card.prompt[lang])}
            className="flex items-start gap-3 rounded-xl border border-border-light bg-warm-white p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-soft-mint/50 disabled:opacity-60 cursor-pointer"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-soft-mint text-deep-teal">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-text-primary">
                {card.title[lang]}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {card.desc[lang]}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

import { useTranslation } from '../../i18n/useTranslation';

/**
 * Clickable suggested questions plus visually secondary quick actions.
 */
export function SuggestedQuestions({ onSelectPrompt, disabled = false }) {
  const { t, language } = useTranslation();
  const suggestions = t('assistant.suggestedQuestions');
  const quickActions = t('assistant.quickActions');

  const tryAskingByLang = {
    en: [
      "What are today's total sales?",
      'How much balance does Ramesh Shah owe?',
      'Which products are low on stock?',
      'Which government schemes are relevant for my grocery business?',
    ],
    hi: [
      'आज मेरी कुल बिक्री कितनी हुई?',
      'रमेश शाह का कितना बकाया है?',
      'कौन-से products का stock कम है?',
      'मेरे grocery business के लिए कौन-सी government schemes relevant हैं?',
    ],
    gu: [
      'આજે મારું કુલ વેચાણ કેટલું થયું?',
      'રમેશ શાહના કેટલા પૈસા બાકી છે?',
      'કયા products નો stock ઓછો છે?',
      'મારા grocery business માટે કઈ government schemes ઉપયોગી છે?',
    ],
  };
  const tryAsking = tryAskingByLang[language] || tryAskingByLang.en;

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <p className="text-sm font-semibold text-text-secondary">
          {t('extra.tryAsking')}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {tryAsking.map((question) => (
            <button
              key={question}
              type="button"
              disabled={disabled}
              onClick={() => onSelectPrompt(question)}
              className="min-h-11 rounded-xl border border-primary/25 bg-soft-mint/35 px-3.5 py-2 text-left text-sm font-semibold text-deep-teal transition-colors hover:border-primary/50 hover:bg-soft-mint/70 disabled:opacity-60 cursor-pointer"
            >
              {question}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        <p className="text-sm font-semibold text-text-secondary">
          {t('assistant.suggestedTitle')}
        </p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {Array.isArray(suggestions) &&
            suggestions.map((question) => (
              <button
                key={question}
                type="button"
                disabled={disabled}
                onClick={() => onSelectPrompt(question)}
                className="min-h-12 rounded-xl border border-border-light bg-surface px-4 py-2.5 text-left text-sm font-semibold text-text-primary transition-colors hover:border-primary/40 hover:bg-soft-mint/50 disabled:opacity-60 cursor-pointer"
              >
                {question}
              </button>
            ))}
        </div>
      </div>

      <div className="space-y-2 border-t border-border-light pt-3">
        <p className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
          {t('assistant.quickActionsTitle')}
        </p>
        <div className="flex flex-wrap gap-2">
          {Array.isArray(quickActions) &&
            quickActions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectPrompt(action.prompt)}
                className="min-h-10 rounded-xl border border-border-light bg-warm-white px-3.5 py-2 text-sm font-medium text-text-secondary transition-colors hover:border-primary/35 hover:text-deep-teal disabled:opacity-60 cursor-pointer"
              >
                {action.label}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

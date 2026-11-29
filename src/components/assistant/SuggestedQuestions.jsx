import { useTranslation } from '../../i18n/useTranslation';

/**
 * Clickable suggested questions plus visually secondary quick actions.
 */
export function SuggestedQuestions({ onSelectPrompt, disabled = false }) {
  const { t } = useTranslation();
  const suggestions = t('assistant.suggestedQuestions');
  const quickActions = t('assistant.quickActions');

  return (
    <div className="space-y-4">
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

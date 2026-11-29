import { Paperclip, Sparkles, Square, User, Volume2 } from 'lucide-react';
import { AdvisorResponseBlock } from './AdvisorResponseBlock';
import { TransactionDraftCard } from './TransactionDraftCard';
import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

/**
 * Distinct message bubble for user and assistant messages,
 * supporting structured AI Advisor blocks and TransactionDraftCards.
 */
export function MessageBubble({
  message,
  isGuest = false,
  isDuplicateSubmitted = false,
  isLoading = false,
  isPlayingAudio = false,
  onPlayAudio,
  onUpdateDraft,
  onConfirmDraft,
  onCancelDraft,
  onSelectFollowUp,
}) {
  const { t } = useTranslation();
  const isUser = message.sender === 'user';
  const hasRichBlock = Boolean(
    message.draft ||
      message.advisorData?.kpis?.length ||
      message.advisorData?.table ||
      message.advisorData?.chart
  );

  return (
    <div
      className={cn(
        'flex items-start gap-2.5',
        isUser ? 'justify-end' : 'justify-start'
      )}
    >
      {!isUser && (
        <div
          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-white"
          aria-hidden="true"
        >
          <Sparkles className="h-4 w-4" />
        </div>
      )}

      <div
        className={cn(
          'rounded-2xl border px-4 py-3',
          hasRichBlock
            ? 'w-full max-w-[92%] sm:max-w-[85%]'
            : 'max-w-[85%] sm:max-w-[75%]',
          isUser
            ? 'border-primary/25 bg-soft-mint/70 text-text-primary'
            : 'border-border-light bg-surface text-text-primary shadow-2xs'
        )}
      >
        <div className="mb-1 flex items-center justify-between gap-3">
          <p className="text-xs font-bold text-deep-teal">
            {isUser ? t('assistant.youLabel') : t('assistant.assistantLabel')}
          </p>
          {!isUser && message.text && onPlayAudio && (
            <button
              type="button"
              onClick={() => onPlayAudio(message)}
              className="inline-flex items-center gap-1 rounded-lg border border-border-light bg-warm-white px-2 py-0.5 text-xs font-medium text-deep-teal hover:bg-soft-mint/60 cursor-pointer transition-colors"
              aria-label={isPlayingAudio ? 'Stop audio' : 'Listen to response'}
              title={isPlayingAudio ? 'Stop audio' : 'Listen'}
            >
              {isPlayingAudio ? (
                <>
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Listen</span>
                </>
              )}
            </button>
          )}
        </div>

        {message.attachmentName && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-2.5 py-1 text-xs font-medium text-text-secondary">
            <Paperclip className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span className="max-w-48 truncate">{message.attachmentName}</span>
          </div>
        )}

        <p className="whitespace-pre-line text-base leading-relaxed">
          {message.text}
        </p>

        {message.advisorData && (
          <AdvisorResponseBlock
            advisorData={message.advisorData}
            onSelectFollowUp={onSelectFollowUp}
            disabled={isLoading}
          />
        )}

        {message.draft && (
          <TransactionDraftCard
            draft={message.draft}
            isGuest={isGuest}
            isDuplicateSubmitted={isDuplicateSubmitted}
            onUpdateDraft={(updates) => onUpdateDraft?.(message.id, updates)}
            onConfirmSave={(draft) => onConfirmDraft?.(message.id, draft)}
            onCancelDraft={() => onCancelDraft?.(message.id)}
          />
        )}
      </div>

      {isUser && (
        <div
          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-soft-mint text-deep-teal"
          aria-hidden="true"
        >
          <User className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}

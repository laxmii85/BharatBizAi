import { MessageSquare, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '../common/Button';
import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

/**
 * Reusable conversation history list for Desktop side panel and Mobile drawer.
 */
export function ConversationHistory({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  isLoading = false,
  error = null,
  onRetry,
}) {
  const { t } = useTranslation();

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <Button
        variant="secondary"
        size="md"
        leftIcon={Plus}
        onClick={onNewChat}
        fullWidth
        className="shrink-0"
      >
        {t('assistant.newChat')}
      </Button>

      {isLoading && (
        <p className="px-2 py-3 text-xs font-medium text-text-secondary">
          {t('extra.loadingConversations')}
        </p>
      )}

      {error && !isLoading && (
        <div className="space-y-2 rounded-xl border border-error/25 bg-surface p-3 text-xs text-error">
          <p>{error}</p>
          {onRetry && (
            <Button
              size="sm"
              variant="outline"
              leftIcon={RefreshCw}
              onClick={onRetry}
            >
              {t('common.retry')}
            </Button>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {!isLoading && conversations.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-text-secondary">
            {t('extra.noConversations')}
          </p>
        )}

        {conversations.map((conv) => {
          const isActive = conv.id === activeConversationId;
          return (
            <div
              key={conv.id}
              className={cn(
                'group flex min-h-12 w-full items-center gap-1 rounded-xl border px-2 py-1.5 transition-colors',
                isActive
                  ? 'border-primary/30 bg-soft-mint/70 text-deep-teal'
                  : 'border-transparent bg-warm-white text-text-primary hover:border-border-light'
              )}
            >
              <button
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2.5 px-1 py-1 text-left text-sm cursor-pointer',
                  isActive ? 'font-semibold' : 'font-medium'
                )}
              >
                <MessageSquare
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {conv.title || t('assistant.untitledChat')}
                </span>
              </button>

              {onDeleteConversation && (conv.isRemote || conversations.length > 1) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(conv.id);
                  }}
                  aria-label="Delete conversation"
                  title="Delete conversation"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-secondary opacity-70 hover:bg-surface hover:text-error hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

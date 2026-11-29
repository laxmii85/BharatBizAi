import { MessageSquare, Plus } from 'lucide-react';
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
}) {
  const { t } = useTranslation();

  return (
    <div className="flex h-full flex-col gap-3">
      <Button
        variant="secondary"
        size="md"
        leftIcon={Plus}
        onClick={onNewChat}
        fullWidth
      >
        {t('assistant.newChat')}
      </Button>

      <div className="flex-1 space-y-1.5 overflow-y-auto">
        {conversations.map((conv) => {
          const isActive = conv.id === activeConversationId;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => onSelectConversation(conv.id)}
              className={cn(
                'flex min-h-12 w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors cursor-pointer',
                isActive
                  ? 'border-primary/30 bg-soft-mint/70 font-semibold text-deep-teal'
                  : 'border-transparent bg-warm-white font-medium text-text-primary hover:border-border-light'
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
          );
        })}
      </div>
    </div>
  );
}

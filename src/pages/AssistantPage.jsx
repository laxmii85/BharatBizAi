import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Building2,
  History,
  MessageSquareText,
  Plus,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/common';
import {
  ChatComposer,
  ConversationHistory,
  MessageBubble,
  SuggestedQuestions,
  VoiceHeroCard,
} from '../components/assistant';
import { assistantService } from '../services/assistantService';
import { transactionDraftService } from '../services/transactionDraftService';
import { useToast } from '../hooks/useToast';
import { useVoiceRecorder, VOICE_STATES } from '../hooks/useVoiceRecorder';
import { useAssistantStore } from '../store/useAssistantStore';
import { useAuthStore } from '../store/useAuthStore';
import { useProfileStore } from '../store/useProfileStore';
import { useTranslation } from '../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../utils/constants';

/**
 * Primary Assistant Home & Chat UI with transaction draft parsing, preview, and confirmation.
 */
export function AssistantPage() {
  const { t, language } = useTranslation();
  const { showToast } = useToast();

  const authStatus = useAuthStore((state) => state.authStatus);
  const user = useAuthStore((state) => state.user);
  const isGuest = authStatus === AUTH_STATUS.GUEST;

  const businessProfile = useProfileStore((state) => state.businessProfile);
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );
  const openBusinessProfile = useProfileStore(
    (state) => state.openBusinessProfile
  );

  const conversations = useAssistantStore((state) => state.conversations);
  const activeConversationId = useAssistantStore(
    (state) => state.activeConversationId
  );
  const isLoading = useAssistantStore((state) => state.isLoading);
  const error = useAssistantStore((state) => state.error);
  const lastFailedPayload = useAssistantStore(
    (state) => state.lastFailedPayload
  );
  const isProfileReminderDismissed = useAssistantStore(
    (state) => state.isProfileReminderDismissed
  );
  const submittedDraftIds = useAssistantStore(
    (state) => state.submittedDraftIds
  );

  const dismissProfileReminder = useAssistantStore(
    (state) => state.dismissProfileReminder
  );
  const startNewConversation = useAssistantStore(
    (state) => state.startNewConversation
  );
  const selectConversation = useAssistantStore(
    (state) => state.selectConversation
  );
  const appendUserMessage = useAssistantStore(
    (state) => state.appendUserMessage
  );
  const appendAssistantMessage = useAssistantStore(
    (state) => state.appendAssistantMessage
  );
  const updateDraftInMessage = useAssistantStore(
    (state) => state.updateDraftInMessage
  );
  const markDraftSubmitted = useAssistantStore(
    (state) => state.markDraftSubmitted
  );
  const setLoading = useAssistantStore((state) => state.setLoading);
  const setError = useAssistantStore((state) => state.setError);
  const clearError = useAssistantStore((state) => state.clearError);

  const {
    voiceState,
    durationSeconds,
    audioLevel,
    transcript,
    setTranscript,
    errorKey,
    startRecording,
    stopRecording,
    cancelRecording,
    resetVoice,
  } = useVoiceRecorder({ language });

  const location = useLocation();
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const voiceSectionRef = useRef(null);
  const handledInitialPromptRef = useRef('');

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ||
    conversations[0];
  const messages = activeConversation?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isLoading]);

  useEffect(() => {
    const promptFromNav = location.state?.initialPrompt;
    if (promptFromNav && handledInitialPromptRef.current !== promptFromNav) {
      handledInitialPromptRef.current = promptFromNav;
      runAssistantQuery({
        text: promptFromNav,
        targetConversationId: activeConversation.id,
      });
    }
  }, [location.state?.initialPrompt, activeConversation.id]);

  const runAssistantQuery = async ({
    text,
    attachmentName = null,
    targetConversationId,
    skipAppendUser = false,
  }) => {
    const convId = targetConversationId || activeConversation.id;

    if (!skipAppendUser) {
      appendUserMessage({
        conversationId: convId,
        text,
        attachmentName,
      });
    }

    clearError();
    setLoading(true);
    try {
      if (transactionDraftService.isTransactionIntent(text)) {
        try {
          const parsedDraft = await transactionDraftService.parseTranscript({
            transcript: text,
            language,
          });

          const needsClarification =
            parsedDraft.status === 'needs_clarification' ||
            (parsedDraft.missing_fields &&
              parsedDraft.missing_fields.length > 0);

          appendAssistantMessage({
            conversationId: convId,
            text: needsClarification
              ? t('transactionDraft.clarificationReply')
              : t('transactionDraft.introReply'),
            draft: {
              ...parsedDraft,
              uiStatus: 'draft',
            },
          });
        } catch (parseErr) {
          if (parseErr?.code === 'INVALID_DRAFT') {
            appendAssistantMessage({
              conversationId: convId,
              text: t('transactionDraft.parseErrorMessage'),
            });
          } else {
            throw parseErr;
          }
        }
      } else {
        const businessContext =
          !isGuest && isBusinessProfileComplete && businessProfile
            ? {
                business_name: businessProfile.businessName,
                category: businessProfile.category,
                business_type: businessProfile.businessType,
                city: businessProfile.city,
                state: businessProfile.state,
              }
            : null;

        const response = await assistantService.sendQuery({
          query: text,
          conversationId: convId,
          language,
          isGuest,
          businessContext,
          attachmentName,
        });

        appendAssistantMessage({
          conversationId: convId,
          text: response.answer,
          advisorData: response,
        });
      }
    } catch (err) {
      const errorMsg =
        err?.code === 'UNAUTHORIZED'
          ? t('advisor.unauthorizedError')
          : t('assistant.errorDesc');
      setError(errorMsg, {
        text,
        attachmentName,
        targetConversationId: convId,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateDraft = (messageId, updates) => {
    updateDraftInMessage({
      conversationId: activeConversation.id,
      messageId,
      updater: updates,
    });
  };

  const handleConfirmDraft = async (messageId, draft) => {
    if (isGuest) return;
    if (submittedDraftIds.includes(draft.draft_id)) {
      updateDraftInMessage({
        conversationId: activeConversation.id,
        messageId,
        updater: {
          uiStatus: 'failed',
          errorMessage: t('transactionDraft.duplicateErrorMessage'),
        },
      });
      return;
    }

    try {
      await transactionDraftService.saveTransaction({ draft });
      markDraftSubmitted(draft.draft_id);
      updateDraftInMessage({
        conversationId: activeConversation.id,
        messageId,
        updater: {
          uiStatus: 'saved',
          status: 'saved',
          errorMessage: '',
        },
      });
      showToast({
        type: 'success',
        title: t('transactionDraft.statuses.saved'),
        message: t('transactionDraft.savedSuccessToast'),
      });
    } catch {
      updateDraftInMessage({
        conversationId: activeConversation.id,
        messageId,
        updater: {
          uiStatus: 'failed',
          errorMessage: t('transactionDraft.saveErrorMessage'),
        },
      });
    }
  };

  const handleCancelDraft = (messageId) => {
    updateDraftInMessage({
      conversationId: activeConversation.id,
      messageId,
      updater: {
        uiStatus: 'cancelled',
        status: 'cancelled',
        errorMessage: '',
      },
    });
  };

  const handleSendFromComposer = ({ text, attachmentName }) => {
    if (isLoading) return;
    runAssistantQuery({
      text,
      attachmentName,
      targetConversationId: activeConversation.id,
    });
  };

  const handleSendTranscript = (editedTranscript) => {
    if (isLoading) return;
    resetVoice();
    runAssistantQuery({
      text: editedTranscript,
      targetConversationId: activeConversation.id,
    });
  };

  const handleComposerMicClick = () => {
    voiceSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    if (voiceState === VOICE_STATES.RECORDING) {
      stopRecording();
    } else if (
      voiceState === VOICE_STATES.IDLE ||
      voiceState === VOICE_STATES.ERROR
    ) {
      startRecording();
    }
  };

  const handleSelectPrompt = (promptText) => {
    if (isLoading) return;
    runAssistantQuery({
      text: promptText,
      targetConversationId: activeConversation.id,
    });
  };

  const handleRetry = () => {
    if (!lastFailedPayload) return;
    runAssistantQuery({
      ...lastFailedPayload,
      skipAppendUser: true,
    });
  };

  const handleNewChat = () => {
    startNewConversation();
    setIsHistoryDrawerOpen(false);
  };

  const handleSelectHistory = (convId) => {
    selectConversation(convId);
    setIsHistoryDrawerOpen(false);
  };

  const businessName =
    !isGuest && isBusinessProfileComplete && businessProfile?.businessName
      ? businessProfile.businessName
      : null;

  const greetingHeading = user?.fullName
    ? `${t('assistant.welcomeNamed')} ${user.fullName}!`
    : t('assistant.welcomeDefault');

  const greetingSubtitle = businessName
    ? `${t('assistant.businessSubtextPrefix')} ${businessName} — ${t('assistant.subtitle')}`
    : t('assistant.title');

  const isVoiceBusy =
    voiceState === VOICE_STATES.RECORDING ||
    voiceState === VOICE_STATES.LISTENING ||
    voiceState === VOICE_STATES.REQUESTING_PERMISSION ||
    voiceState === VOICE_STATES.PROCESSING;

  return (
    <div className="space-y-4">
      {/* Guest Subtle Account Creation Bar */}
      {isGuest && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-border-light bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-text-secondary">
            {t('assistant.guestSubtleText')}
          </p>
          <Link to={ROUTES.LOGIN} className="shrink-0">
            <Button variant="secondary" size="sm" leftIcon={Smartphone} fullWidth>
              {t('assistant.guestCreateAccount')}
            </Button>
          </Link>
        </div>
      )}

      {/* Dismissible Business Profile Incomplete Reminder (Registered users only) */}
      {!isGuest && !isBusinessProfileComplete && !isProfileReminderDismissed && (
        <div className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-soft-mint/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-deep-teal">
            {t('assistant.completeProfilePrompt')}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              leftIcon={Building2}
              onClick={openBusinessProfile}
            >
              {t('assistant.completeProfileAction')}
            </Button>
            <button
              type="button"
              onClick={dismissProfileReminder}
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl text-deep-teal hover:bg-soft-mint cursor-pointer"
              aria-label={t('assistant.dismissReminder')}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile / Tablet History & New Chat Toolbar */}
      <div className="flex items-center justify-between gap-2 xl:hidden">
        <Button
          variant="outline"
          size="sm"
          leftIcon={History}
          onClick={() => setIsHistoryDrawerOpen(true)}
        >
          {t('assistant.historyTitle')}
        </Button>

        <Button
          variant="secondary"
          size="sm"
          leftIcon={Plus}
          onClick={handleNewChat}
        >
          {t('assistant.newChat')}
        </Button>
      </div>

      {/* Main Two-Column Assistant Layout */}
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        {/* Primary Chat & Voice Workspace */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* Welcome Header */}
          <Card padding="md" className="bg-surface">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-deep-teal">
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t('assistant.badge')}
                </span>
                {businessName && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border-light bg-warm-white px-3 py-1 text-xs font-semibold text-text-primary">
                    <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    {businessName}
                  </span>
                )}
              </div>

              <h2 className="text-2xl font-bold text-text-primary sm:text-3xl">
                {greetingHeading}
              </h2>
              <p className="text-base text-text-secondary">
                {greetingSubtitle}
              </p>
              <p className="text-xs text-text-secondary">
                {t('assistant.demoModeNotice')}
              </p>
            </div>
          </Card>

          {/* Prominent Large Voice Interaction Area */}
          <div ref={voiceSectionRef}>
            <VoiceHeroCard
              voiceState={voiceState}
              durationSeconds={durationSeconds}
              audioLevel={audioLevel}
              transcript={transcript}
              onTranscriptChange={setTranscript}
              errorKey={errorKey}
              onStartRecording={startRecording}
              onStopRecording={stopRecording}
              onCancelRecording={cancelRecording}
              onSendTranscript={handleSendTranscript}
              onResetVoice={resetVoice}
            />
          </div>

          {/* Conversation Area */}
          <Card padding="md" className="flex flex-col gap-5">
            {messages.length === 0 && !isLoading && !error ? (
              <div className="space-y-6">
                <EmptyState
                  icon={MessageSquareText}
                  title={t('assistant.emptyTitle')}
                  description={t('assistant.emptyDesc')}
                  className="border-0 bg-warm-white py-8"
                />
                <SuggestedQuestions
                  onSelectPrompt={handleSelectPrompt}
                  disabled={isLoading}
                />
              </div>
            ) : (
              <div className="space-y-4" aria-live="polite">
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isGuest={isGuest}
                    isLoading={isLoading}
                    isDuplicateSubmitted={
                      msg.draft
                        ? submittedDraftIds.includes(msg.draft.draft_id)
                        : false
                    }
                    onUpdateDraft={handleUpdateDraft}
                    onConfirmDraft={handleConfirmDraft}
                    onCancelDraft={handleCancelDraft}
                    onSelectFollowUp={handleSelectPrompt}
                  />
                ))}

                {isLoading && (
                  <LoadingState
                    message={t('assistant.thinking')}
                    className="border-dashed py-6"
                  />
                )}

                {error && (
                  <ErrorState
                    title={t('assistant.errorTitle')}
                    description={error}
                    onRetry={handleRetry}
                    retryLabel={t('common.retry')}
                  />
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </Card>

          {/* Chat Composer */}
          <ChatComposer
            onSend={handleSendFromComposer}
            onMicClick={handleComposerMicClick}
            isVoicePreviewActive={isVoiceBusy}
            disabled={isLoading}
          />
        </div>

        {/* Desktop Conversation History Sidebar */}
        <aside
          aria-label={t('assistant.historyTitle')}
          className="hidden xl:block xl:w-72 xl:shrink-0"
        >
          <Card title={t('assistant.historyTitle')} padding="sm">
            <div className="max-h-[70vh]">
              <ConversationHistory
                conversations={conversations}
                activeConversationId={activeConversation.id}
                onSelectConversation={handleSelectHistory}
                onNewChat={handleNewChat}
              />
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile / Tablet Slide-over History Drawer */}
      {isHistoryDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('assistant.historyTitle')}
        >
          <div
            className="fixed inset-0 bg-text-primary/45"
            onClick={() => setIsHistoryDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-surface p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-border-light pb-3">
              <h2 className="text-lg font-bold text-text-primary">
                {t('assistant.historyTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setIsHistoryDrawerOpen(false)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border-light px-3 py-1.5 text-sm font-semibold text-text-primary hover:bg-warm-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>{t('common.close')}</span>
              </button>
            </div>

            <ConversationHistory
              conversations={conversations}
              activeConversationId={activeConversation.id}
              onSelectConversation={handleSelectHistory}
              onNewChat={handleNewChat}
            />
          </div>
        </div>
      )}
    </div>
  );
}

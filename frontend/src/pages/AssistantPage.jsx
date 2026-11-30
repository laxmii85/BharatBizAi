import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  History,
  Plus,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  ErrorState,
  LoadingState,
} from '../components/common';
import {
  ChatComposer,
  MessageBubble,
  SuggestedQuestions,
  VoiceHeroCard,
} from '../components/assistant';
import { BusinessCapabilityCards } from '../components/assistant/BusinessCapabilityCards';
import { assistantService } from '../services/assistantService';
import { chatService } from '../services/chatService';
import { transactionDraftService } from '../services/transactionDraftService';
import { voiceService } from '../services/voiceService';
import { useToast } from '../hooks/useToast';
import { useVoiceRecorder, VOICE_STATES } from '../hooks/useVoiceRecorder';
import { useAppStore } from '../store/useAppStore';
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

  const openMobileMenu = useAppStore((state) => state.openMobileMenu);

  const conversations = useAssistantStore((state) => state.conversations);
  const activeConversationId = useAssistantStore(
    (state) => state.activeConversationId
  );
  const isLoading = useAssistantStore((state) => state.isLoading);
  const isMessagesLoading = useAssistantStore(
    (state) => state.isMessagesLoading
  );
  const hasLoadedRemoteHistory = useAssistantStore(
    (state) => state.hasLoadedRemoteHistory
  );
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
  const loadConversations = useAssistantStore(
    (state) => state.loadConversations
  );
  const createRemoteConversation = useAssistantStore(
    (state) => state.createRemoteConversation
  );
  const syncConversationFromServer = useAssistantStore(
    (state) => state.syncConversationFromServer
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

  const [voiceLanguage, setVoiceLanguage] = useState(language || 'en');

  useEffect(() => {
    if (language === 'hi' || language === 'gu' || language === 'en') {
      setVoiceLanguage(language);
    }
  }, [language]);

  const {
    voiceState,
    durationSeconds,
    audioLevel,
    transcript,
    setTranscript,
    detectedLanguage,
    errorKey,
    startRecording,
    stopRecording,
    cancelRecording,
    resetVoice,
  } = useVoiceRecorder({ language: voiceLanguage });

  const location = useLocation();
  const navigate = useNavigate();
  const [playingMessageId, setPlayingMessageId] = useState(null);
  const messagesEndRef = useRef(null);
  const voiceSectionRef = useRef(null);
  const handledInitialPromptRef = useRef('');
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const abortControllerRef = useRef(null);

  const stopTtsAudio = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore audio pause errors
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setPlayingMessageId(null);
  };

  useEffect(() => {
    if (authStatus === AUTH_STATUS.REGISTERED && !hasLoadedRemoteHistory) {
      loadConversations();
    }
  }, [authStatus, hasLoadedRemoteHistory, loadConversations]);

  useEffect(() => {
    return () => {
      stopTtsAudio();
    };
  }, []);

  const playTtsAudio = async ({ text, lang = 'en', messageId = null }) => {
    const cleanText = (text || '').trim();
    if (!cleanText) return;

    if (messageId && playingMessageId === messageId) {
      stopTtsAudio();
      return;
    }

    stopTtsAudio();
    if (messageId) setPlayingMessageId(messageId);

    try {
      const audioBlob = await voiceService.synthesizeSpeech({
        text: cleanText,
        language: lang,
      });
      if (!audioBlob) {
        setPlayingMessageId(null);
        return;
      }

      const url = URL.createObjectURL(audioBlob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopTtsAudio();
      audio.onerror = () => stopTtsAudio();
      await audio.play();
    } catch {
      // Fallback to browser SpeechSynthesis if backend TTS is unavailable
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          const utterance = new SpeechSynthesisUtterance(cleanText);
          utterance.lang =
            lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN';
          utterance.onend = () => setPlayingMessageId(null);
          utterance.onerror = () => setPlayingMessageId(null);
          window.speechSynthesis.speak(utterance);
          return;
        } catch {
          // Ignore browser TTS error
        }
      }
      setPlayingMessageId(null);
    }
  };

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
    queryLanguage = null,
    shouldPlayAudio = false,
  }) => {
    let convId = targetConversationId || activeConversation.id;
    const effectiveLanguage = queryLanguage || language;
    const isTxn = isGuest && transactionDraftService.isTransactionIntent(text);

    clearError();
    setLoading(true);
    try {
      if (!isGuest && !isTxn) {
        const targetConv = conversations.find((c) => c.id === convId);
        if (!targetConv?.isRemote) {
          convId = await createRemoteConversation({
            title: text.slice(0, 48),
            language: effectiveLanguage,
          });
        }
      }

      if (!skipAppendUser) {
        appendUserMessage({
          conversationId: convId,
          text,
          attachmentName,
        });
      }

      if (isTxn) {
        try {
          const parsedDraft = await transactionDraftService.parseTranscript({
            transcript: text,
            language: effectiveLanguage,
          });

          const needsClarification =
            parsedDraft.status === 'needs_clarification' ||
            (parsedDraft.missing_fields &&
              parsedDraft.missing_fields.length > 0);

          const replyText = needsClarification
            ? t('transactionDraft.clarificationReply')
            : t('transactionDraft.introReply');

          appendAssistantMessage({
            conversationId: convId,
            text: replyText,
            language: effectiveLanguage,
            draft: {
              ...parsedDraft,
              uiStatus: 'draft',
            },
          });

          if (shouldPlayAudio) {
            playTtsAudio({ text: replyText, lang: effectiveLanguage });
          }
        } catch (parseErr) {
          if (parseErr?.code === 'INVALID_DRAFT') {
            appendAssistantMessage({
              conversationId: convId,
              text: t('transactionDraft.parseErrorMessage'),
              language: effectiveLanguage,
            });
          } else {
            throw parseErr;
          }
        }
      } else if (!isGuest) {
        const pendingDraftMsg = [...messages]
          .reverse()
          .find((m) => m.draft && m.draft.uiStatus === 'draft' && m.draft.draft_id);

        const controller = new AbortController();
        abortControllerRef.current = controller;

        const data = await chatService.sendMessage({
          conversationId: convId,
          content: text,
          language: effectiveLanguage,
          pendingDraftId: pendingDraftMsg?.draft?.draft_id || null,
          signal: controller.signal,
        });

        syncConversationFromServer({
          conversation: data.conversation,
          userMessage: null,
          assistantMessage: data.assistant_message,
        });

        if (data.intent === 'confirm_pending_draft' && pendingDraftMsg) {
          await handleConfirmDraft(pendingDraftMsg.id, pendingDraftMsg.draft);
        } else if (data.intent === 'cancel_pending_draft' && pendingDraftMsg) {
          handleCancelDraft(pendingDraftMsg.id);
        }

        const navRoute = data.navigation_action?.route;
        if (navRoute && Object.values(ROUTES).includes(navRoute)) {
          navigate(navRoute);
        }

        const responseLang = data.language || effectiveLanguage;
        if (shouldPlayAudio && data.answer) {
          playTtsAudio({ text: data.answer, lang: responseLang });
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
          language: effectiveLanguage,
          isGuest,
          businessContext,
          attachmentName,
        });

        const responseLang = response.language || effectiveLanguage;
        appendAssistantMessage({
          conversationId: convId,
          text: response.answer,
          language: responseLang,
          advisorData: response,
        });

        if (shouldPlayAudio && response.answer) {
          playTtsAudio({ text: response.answer, lang: responseLang });
        }
      }
    } catch (err) {
      if (
        err?.name === 'CanceledError' ||
        err?.code === 'ERR_CANCELED' ||
        abortControllerRef.current?.signal?.aborted
      ) {
        return;
      }
      const errorMsg =
        err?.code === 'UNAUTHORIZED'
          ? t('advisor.unauthorizedError')
          : t('assistant.errorDesc');
      setError(errorMsg, {
        text,
        attachmentName,
        targetConversationId: convId,
        queryLanguage: effectiveLanguage,
        shouldPlayAudio,
      });
    } finally {
      abortControllerRef.current = null;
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
      const savedResult = await transactionDraftService.saveTransaction({ draft });
      markDraftSubmitted(draft.draft_id);
      updateDraftInMessage({
        conversationId: activeConversation.id,
        messageId,
        updater: {
          uiStatus: 'saved',
          status: 'saved',
          savedInvoiceId: savedResult?.id || null,
          savedInvoiceNumber: savedResult?.invoice_number || null,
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

  const handleCreateGstInvoice = (advisorData) => {
    const kpis = Array.isArray(advisorData?.kpis) ? advisorData.kpis : [];
    const taxableKpi = kpis.find((k) => /taxable/i.test(k.label || ''));
    const gstKpi = kpis.find((k) => /gst/i.test(k.label || ''));
    const taxableAmt = taxableKpi
      ? Number(String(taxableKpi.value || '').replace(/[^0-9.]/g, '')) || 0
      : 0;
    const rateMatch = gstKpi ? String(gstKpi.label || '').match(/(\d+(?:\.\d+)?)\s*%/) : null;
    const gstRate = rateMatch ? Number(rateMatch[1]) : 18;

    appendAssistantMessage({
      conversationId: activeConversation.id,
      text:
        language === 'hi'
          ? 'नीचे GST इनवॉइस फॉर्म खोल दिया गया है। आप ग्राहक और आइटम विवरण एडिट करके बिल सेव और PDF डाउनलोड कर सकते हैं।'
          : language === 'gu'
            ? 'નીચે GST ઇન્વોઇસ ફોર્મ ખોલ્યું છે. તમે ગ્રાહક અને આઇટમ વિગતો એડિટ કરીને બિલ સેવ અને PDF ડાઉનલોડ કરી શકો છો.'
            : 'I have opened the GST Invoice form below. Edit customer or item details if needed, then click Confirm & Save to generate and download the GST Bill PDF.',
      language,
      draft: {
        draft_id: `invoice-${Date.now()}`,
        form_type: 'invoice',
        module: 'invoices',
        action_type: 'open_form',
        customer_name: '',
        customer_phone: '',
        invoice_date: new Date().toISOString().slice(0, 10),
        items: [
          {
            product_id: null,
            name: 'Goods / Services',
            quantity: 1,
            unit: 'pcs',
            unit_price: taxableAmt,
            tax_rate: gstRate,
          },
        ],
        notes: 'GST Invoice',
        uiStatus: 'draft',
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
    const spokenLang = detectedLanguage || language;
    resetVoice();
    runAssistantQuery({
      text: editedTranscript,
      targetConversationId: activeConversation.id,
      queryLanguage: spokenLang,
      shouldPlayAudio: true,
    });
  };

  const handleStopOngoing = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    stopTtsAudio();
    resetVoice();
    setLoading(false);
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

  const handleNewChat = async () => {
    if (!isGuest) {
      try {
        await createRemoteConversation({ language });
      } catch {
        startNewConversation();
      }
    } else {
      startNewConversation();
    }
  };

  const businessName =
    !isGuest && isBusinessProfileComplete && businessProfile?.businessName
      ? businessProfile.businessName
      : null;

  const managerTitle =
    language === 'hi'
      ? 'BharatBiz AI – आपका डिजिटल बिज़नेस मैनेजर'
      : language === 'gu'
        ? 'BharatBiz AI – તમારો ડિજિટલ બિઝનેસ મેનેજર'
        : 'BharatBiz AI – Your Digital Business Manager';

  const managerSubtitle =
    language === 'hi'
      ? 'आसान आवाज़ या टेक्स्ट कमांड से अपने व्यापार को समझें, संभालें और आगे बढ़ाएं।'
      : language === 'gu'
        ? 'સરળ અવાજ અથવા ટેક્સ્ટ કમાન્ડથી તમારા વ્યાપારને સમજો, સંભાળો અને આગળ વધારો.'
        : 'Manage, understand and grow your business using simple voice or text commands.';

  const greetingHeading = user?.fullName
    ? `${managerTitle} (${user.fullName})`
    : managerTitle;

  const greetingSubtitle = businessName
    ? `${businessName} — ${managerSubtitle}`
    : managerSubtitle;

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
      <div className="flex items-center justify-between gap-2 lg:hidden">
        {!isGuest ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={History}
            onClick={openMobileMenu}
          >
            {t('assistant.historyTitle')}
          </Button>
        ) : (
          <div />
        )}

        <Button
          variant="secondary"
          size="sm"
          leftIcon={Plus}
          onClick={handleNewChat}
        >
          {t('assistant.newChat')}
        </Button>
      </div>

      {/* Main Assistant Workspace */}
      <div className="flex flex-col gap-4">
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
              voiceLanguage={voiceLanguage}
              onVoiceLanguageChange={setVoiceLanguage}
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
                <BusinessCapabilityCards
                  onSelectPrompt={handleSelectPrompt}
                  disabled={isLoading}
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
                    isPlayingAudio={playingMessageId === msg.id}
                    onPlayAudio={(message) =>
                      playTtsAudio({
                        text: message.text,
                        lang: message.language || language,
                        messageId: message.id,
                      })
                    }
                    isDuplicateSubmitted={
                      msg.draft
                        ? submittedDraftIds.includes(msg.draft.draft_id)
                        : false
                    }
                    onUpdateDraft={handleUpdateDraft}
                    onConfirmDraft={handleConfirmDraft}
                    onCancelDraft={handleCancelDraft}
                    onCreateGstInvoice={handleCreateGstInvoice}
                    onSelectFollowUp={handleSelectPrompt}
                  />
                ))}

                {(isLoading || isMessagesLoading) && (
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
            onStop={handleStopOngoing}
            isVoicePreviewActive={isVoiceBusy}
            isSpeaking={Boolean(playingMessageId)}
            disabled={isLoading}
          />
        </div>
      </div>
    </div>
  );
}

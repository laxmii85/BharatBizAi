import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useVoiceRecorder, VOICE_STATES } from '../../hooks/useVoiceRecorder';
import { chatService } from '../../services/chatService';
import { voiceService } from '../../services/voiceService';
import { useAssistantStore } from '../../store/useAssistantStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../../utils/constants';
import { MarkdownText } from '../assistant/MarkdownText';
import { cn } from '../../utils/cn';

function resolveModuleContext(pathname) {
  if (!pathname) return null;
  if (pathname.includes('/schemes')) return 'schemes';
  if (pathname.includes('/products')) return 'products';
  if (pathname.includes('/khata')) return 'khata';
  if (pathname.includes('/customers')) return 'customers';
  if (pathname.includes('/suppliers')) return 'suppliers';
  if (pathname.includes('/invoices')) return 'invoices';
  if (pathname.includes('/transactions')) return 'transactions';
  if (pathname.includes('/insights')) return 'insights';
  if (pathname.includes('/dashboard')) return 'dashboard';
  if (pathname.includes('/settings')) return 'settings';
  return null;
}

/**
 * Global floating voice command & Q&A assistant rendered across Business Dashboard pages.
 * Stop stops recording and opens the editable transcript preview; Send queries Gemini
 * with the active module's context and displays the grounded answer inline.
 */
export function GlobalVoiceButton() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const { showToast } = useToast();

  const authStatus = useAuthStore((state) => state.authStatus);
  const isAssistantPage =
    pathname === ROUTES.ASSISTANT || pathname.startsWith(`${ROUTES.ASSISTANT}/`);

  const conversations = useAssistantStore((state) => state.conversations);
  const activeConversationId = useAssistantStore(
    (state) => state.activeConversationId
  );
  const createRemoteConversation = useAssistantStore(
    (state) => state.createRemoteConversation
  );
  const appendUserMessage = useAssistantStore(
    (state) => state.appendUserMessage
  );
  const syncConversationFromServer = useAssistantStore(
    (state) => state.syncConversationFromServer
  );

  const {
    voiceState,
    transcript,
    detectedLanguage,
    errorKey,
    startRecording,
    stopRecording,
    cancelRecording,
    resetVoice,
  } = useVoiceRecorder({ language: language || 'en' });

  const [editedText, setEditedText] = useState(null);
  const [isSending, setIsSending] = useState(false);
  const [inlineResponse, setInlineResponse] = useState(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const abortRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);

  if (authStatus !== AUTH_STATUS.REGISTERED || isAssistantPage) {
    return null;
  }

  const stopAudio = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsPlayingAudio(false);
  };

  const playResponseAudio = async (text, lang) => {
    const clean = (text || '').trim();
    if (!clean) return;
    stopAudio();
    try {
      setIsPlayingAudio(true);
      const blob = await voiceService.synthesizeSpeech({
        text: clean,
        language: lang || language || 'en',
      });
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopAudio();
      audio.onerror = () => stopAudio();
      await audio.play();
    } catch {
      stopAudio();
    }
  };

  const isRecording =
    voiceState === VOICE_STATES.REQUESTING_PERMISSION ||
    voiceState === VOICE_STATES.LISTENING ||
    voiceState === VOICE_STATES.RECORDING;
  const isTranscribing =
    voiceState === VOICE_STATES.STOPPING ||
    voiceState === VOICE_STATES.PROCESSING;
  const isPreview = voiceState === VOICE_STATES.TRANSCRIPT_AVAILABLE;
  const isError = voiceState === VOICE_STATES.ERROR;
  const isOpen =
    isRecording ||
    isTranscribing ||
    isPreview ||
    isError ||
    isSending ||
    Boolean(inlineResponse);

  const displayTranscript = editedText !== null ? editedText : transcript || '';

  const handleCancelAll = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    stopAudio();
    setIsSending(false);
    setEditedText(null);
    setInlineResponse(null);
    cancelRecording();
    resetVoice();
  };

  const handleSendVoiceCommand = async () => {
    const clean = displayTranscript.trim();
    if (!clean || isSending) return;

    setIsSending(true);
    setInlineResponse(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const effectiveLang = detectedLanguage || language || 'en';

    try {
      let convId = activeConversationId;
      const activeConv = conversations.find((c) => c.id === convId);
      if (!activeConv?.isRemote) {
        convId = await createRemoteConversation({
          title: clean.slice(0, 48),
          language: effectiveLang,
        });
      }

      appendUserMessage({
        conversationId: convId,
        text: clean,
      });

      let data;
      try {
        data = await chatService.sendMessage({
          conversationId: convId,
          content: clean,
          language: effectiveLang,
          messageType: 'voice',
          moduleContext: resolveModuleContext(pathname),
          signal: controller.signal,
        });
      } catch (sendErr) {
        if (sendErr?.response?.status === 404 || sendErr?.status === 404) {
          convId = await createRemoteConversation({
            title: clean.slice(0, 48),
            language: effectiveLang,
          });
          data = await chatService.sendMessage({
            conversationId: convId,
            content: clean,
            language: effectiveLang,
            messageType: 'voice',
            moduleContext: resolveModuleContext(pathname),
            signal: controller.signal,
          });
        } else {
          throw sendErr;
        }
      }

      syncConversationFromServer({
        conversation: data.conversation,
        userMessage: null,
        assistantMessage: data.assistant_message,
      });

      setEditedText(null);
      resetVoice();

      const navRoute = data.navigation_action?.route;
      if (navRoute && Object.values(ROUTES).includes(navRoute)) {
        navigate(navRoute);
        return;
      }

      if (data.draft) {
        navigate(ROUTES.ASSISTANT);
        return;
      }

      setInlineResponse({
        question: clean,
        answer: data.answer || data.reply || '',
        language: data.language || effectiveLang,
        kpis: Array.isArray(data.kpis) ? data.kpis : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
      if (data.answer) {
        playResponseAudio(data.answer, data.language || effectiveLang);
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
        showToast({
          type: 'error',
          title: t('assistant.errorTitle'),
          message: t('assistant.errorDesc'),
        });
      }
    } finally {
      abortRef.current = null;
      setIsSending(false);
    }
  };

  return (
    <div className="fixed right-4 bottom-20 z-40 flex flex-col items-end gap-2 sm:right-6 lg:bottom-6">
      {isOpen && (
        <div className="w-80 max-w-[calc(100vw-2rem)] sm:w-96 rounded-2xl border border-border-light bg-surface p-3.5 shadow-xl">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-deep-teal">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {isRecording
                ? t('globalVoice.listening')
                : isTranscribing
                  ? t('globalVoice.transcribing')
                  : isSending
                    ? t('globalVoice.askingGemini')
                    : isError
                      ? t('globalVoice.voiceError')
                      : inlineResponse
                        ? t('brandName')
                        : t('globalVoice.reviewAndSend')}
            </span>
            <button
              type="button"
              onClick={handleCancelAll}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary hover:bg-warm-white hover:text-text-primary cursor-pointer"
              aria-label={t('globalVoice.closeLabel')}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {isRecording && (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-text-secondary">
                {t('globalVoice.speakPrompt')}
              </p>
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-error px-3 py-2 text-xs font-semibold text-white hover:bg-error/90 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {t('globalVoice.stop')}
              </button>
            </div>
          )}

          {(isTranscribing || isSending) && (
            <div className="flex items-center justify-between gap-2 py-1">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-text-secondary">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                {isTranscribing ? t('globalVoice.convertingSpeech') : t('globalVoice.gettingResponse')}
              </span>
              <button
                type="button"
                onClick={handleCancelAll}
                className="inline-flex items-center gap-1 rounded-lg bg-error px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-error/90 cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                {t('globalVoice.stop')}
              </button>
            </div>
          )}

          {isError && (
            <div className="space-y-2">
              <p className="text-xs text-error">
                {errorKey ? t(errorKey) : t('globalVoice.captureError')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditedText(null);
                  resetVoice();
                  startRecording();
                }}
                className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover cursor-pointer"
              >
                {t('globalVoice.tryAgain')}
              </button>
            </div>
          )}

          {isPreview && !isSending && (
            <div className="space-y-2.5">
              <textarea
                rows={2}
                value={displayTranscript}
                onChange={(e) => setEditedText(e.target.value)}
                className="w-full rounded-xl border border-border-light bg-warm-white p-2 text-sm text-text-primary focus:bg-surface"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelAll}
                  className="rounded-xl border border-border-light px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-warm-white cursor-pointer"
                >
                  {t('globalVoice.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSendVoiceCommand}
                  disabled={!displayTranscript.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('globalVoice.send')}
                </button>
              </div>
            </div>
          )}

          {inlineResponse && !isRecording && !isTranscribing && !isPreview && !isSending && (
            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
              <p className="rounded-xl bg-soft-mint/60 px-2.5 py-1.5 text-xs font-semibold text-deep-teal">
                “{inlineResponse.question}”
              </p>

              <div className="text-xs leading-relaxed text-text-primary sm:text-sm">
                <MarkdownText content={inlineResponse.answer} />
              </div>

              {inlineResponse.kpis.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {inlineResponse.kpis.slice(0, 4).map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-lg border border-border-light bg-warm-white p-2"
                    >
                      <p className="text-[11px] font-medium text-text-secondary">
                        {kpi.label}
                      </p>
                      <p className="text-xs font-bold text-deep-teal">
                        {kpi.value}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {inlineResponse.sources.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {inlineResponse.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-border-light bg-warm-white px-2 py-1 text-[11px] font-semibold text-primary hover:bg-soft-mint/50"
                    >
                      <span>{src.title}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-light pt-2">
                <button
                  type="button"
                  onClick={() =>
                    isPlayingAudio
                      ? stopAudio()
                      : playResponseAudio(inlineResponse.answer, inlineResponse.language)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-border-light bg-warm-white px-2.5 py-1 text-xs font-semibold text-deep-teal hover:bg-soft-mint/50 cursor-pointer"
                >
                  {isPlayingAudio ? (
                    <>
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>{t('globalVoice.stopVoice')}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('globalVoice.listen')}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopAudio();
                    setInlineResponse(null);
                    navigate(ROUTES.ASSISTANT);
                  }}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  {t('globalVoice.openInAssistant')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          if (isRecording) {
            stopRecording();
          } else if (isOpen && !inlineResponse) {
            handleCancelAll();
          } else {
            stopAudio();
            setInlineResponse(null);
            setEditedText(null);
            startRecording();
          }
        }}
        aria-label={isRecording ? t('globalVoice.stopRecordingLabel') : t('globalVoice.voiceCommandLabel')}
        title={isRecording ? t('globalVoice.stopRecordingTitle') : t('globalVoice.speakCommandTitle')}
        className={cn(
          'flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary',
          isRecording
            ? 'bg-error text-white animate-pulse'
            : 'bg-primary text-white hover:bg-primary-hover'
        )}
      >
        {isRecording ? (
          <Square className="h-5 w-5 fill-current" aria-hidden="true" />
        ) : (
          <Mic className="h-6 w-6" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

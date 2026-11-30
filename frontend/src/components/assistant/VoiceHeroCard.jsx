import { Mic, RefreshCw, Send, Square, X } from 'lucide-react';
import { Button } from '../common/Button';
import { VoiceOrb } from './VoiceOrb';
import { VOICE_STATES } from '../../hooks/useVoiceRecorder';
import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

function formatTimer(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/**
 * Prominent BharatBiz AI Voice Interaction Card handling all 8 voice states:
 * Idle, Requesting Permission, Listening, Recording, Stopping, Processing,
 * Transcript Available (review/edit/send), and Error.
 */
export function VoiceHeroCard({
  voiceState,
  durationSeconds,
  audioLevel,
  transcript,
  onTranscriptChange,
  voiceLanguage = 'en',
  onVoiceLanguageChange,
  errorKey,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  onSendTranscript,
  onResetVoice,
}) {
  const { t } = useTranslation();

  const handleSend = (event) => {
    event.preventDefault();
    const trimmed = (transcript || '').trim();
    if (!trimmed) return;
    onSendTranscript(trimmed);
  };

  return (
    <section
      aria-label={t('voice.title')}
      className={cn(
        'rounded-2xl border p-5 transition-colors',
        voiceState === VOICE_STATES.ERROR
          ? 'border-error/30 bg-surface'
          : 'border-[#DFC9FF] bg-ai-accent/45'
      )}
    >
      {/* IDLE STATE */}
      {voiceState === VOICE_STATES.IDLE && (
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <VoiceOrb voiceState={voiceState} onClick={onStartRecording} />
            <div className="space-y-1">
              <p className="text-xs font-bold tracking-wide text-deep-teal uppercase">
                {t('voice.title')}
              </p>
              <p className="max-w-md text-base font-medium text-text-primary">
                {t('voice.idleDesc')}
              </p>
              {onVoiceLanguageChange && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 sm:justify-start">
                  {[
                    { code: 'hi', label: 'हिंदी' },
                    { code: 'gu', label: 'ગુજરાતી' },
                    { code: 'en', label: 'English' },
                  ].map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => onVoiceLanguageChange(opt.code)}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                        voiceLanguage === opt.code
                          ? 'border-primary bg-primary text-white'
                          : 'border-border-light bg-surface text-text-secondary hover:border-primary/40 hover:text-deep-teal'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <Button
            size="lg"
            leftIcon={Mic}
            onClick={onStartRecording}
            className="w-full sm:w-auto sm:shrink-0"
          >
            {t('voice.idleButton')}
          </Button>
        </div>
      )}

      {/* REQUESTING PERMISSION STATE */}
      {voiceState === VOICE_STATES.REQUESTING_PERMISSION && (
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <VoiceOrb voiceState={voiceState} />
            <div className="space-y-1">
              <p className="text-base font-bold text-deep-teal">
                {t('voice.requestingPermission')}
              </p>
              <p className="text-sm text-text-secondary">
                {t('voice.requestingPermissionDesc')}
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="md"
            leftIcon={X}
            onClick={onCancelRecording}
          >
            {t('voice.cancelButton')}
          </Button>
        </div>
      )}

      {/* LISTENING / RECORDING / STOPPING STATES */}
      {(voiceState === VOICE_STATES.LISTENING ||
        voiceState === VOICE_STATES.RECORDING ||
        voiceState === VOICE_STATES.STOPPING) && (
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <VoiceOrb voiceState={voiceState} audioLevel={audioLevel} />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">
                  {voiceState === VOICE_STATES.LISTENING
                    ? t('voice.listening')
                    : voiceState === VOICE_STATES.STOPPING
                      ? t('voice.stopping')
                      : t('voice.recording')}
                </span>
                <span className="rounded-full bg-surface px-3 py-1 font-mono text-sm font-bold text-deep-teal border border-border-light">
                  {formatTimer(durationSeconds)}
                </span>
              </div>
              <p className="text-sm text-text-secondary">
                {t('voice.idleDesc')}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:shrink-0">
            <Button
              size="lg"
              variant="danger"
              leftIcon={Square}
              disabled={voiceState === VOICE_STATES.STOPPING}
              onClick={onStopRecording}
            >
              {t('voice.stopButton')}
            </Button>
            <Button
              size="lg"
              variant="outline"
              leftIcon={X}
              onClick={onCancelRecording}
            >
              {t('voice.cancelButton')}
            </Button>
          </div>
        </div>
      )}

      {/* PROCESSING STATE */}
      {voiceState === VOICE_STATES.PROCESSING && (
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <VoiceOrb voiceState={voiceState} />
          <div className="space-y-1">
            <p className="text-base font-bold text-deep-teal">
              {t('voice.processing')}
            </p>
            <p className="text-sm text-text-secondary">
              {t('voice.processingDesc')}
            </p>
          </div>
        </div>
      )}

      {/* TRANSCRIPT AVAILABLE STATE (Review, Edit, Send) */}
      {voiceState === VOICE_STATES.TRANSCRIPT_AVAILABLE && (
        <form onSubmit={handleSend} className="space-y-4">
          <div className="space-y-1">
            <p className="text-base font-bold text-deep-teal">
              {t('voice.transcriptTitle')}
            </p>
            <p className="text-sm text-text-secondary">
              {t('voice.transcriptHint')}
            </p>
          </div>

          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => onTranscriptChange(e.target.value)}
            aria-label={t('voice.transcriptLabel')}
            className="w-full rounded-xl border border-primary/30 bg-surface px-4 py-3 text-base text-text-primary focus-visible:outline-primary"
          />

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="md"
                leftIcon={RefreshCw}
                onClick={onStartRecording}
              >
                {t('voice.recordAgainButton')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="md"
                leftIcon={X}
                onClick={onResetVoice}
              >
                {t('voice.cancelButton')}
              </Button>
            </div>

            <Button
              type="submit"
              size="lg"
              leftIcon={Send}
              disabled={!transcript.trim()}
            >
              {t('voice.sendTranscriptButton')}
            </Button>
          </div>
        </form>
      )}

      {/* ERROR STATE */}
      {voiceState === VOICE_STATES.ERROR && (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left"
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <VoiceOrb voiceState={voiceState} />
            <div className="space-y-1">
              <p className="text-base font-bold text-error">
                {t('voice.title')}
              </p>
              <p className="max-w-xl text-sm font-medium text-text-primary">
                {t(errorKey || 'voice.errors.recordingFailed')}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:shrink-0">
            <Button
              size="md"
              leftIcon={RefreshCw}
              onClick={onStartRecording}
            >
              {t('voice.retryButton')}
            </Button>
            <Button
              size="md"
              variant="outline"
              leftIcon={X}
              onClick={onResetVoice}
            >
              {t('voice.cancelButton')}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

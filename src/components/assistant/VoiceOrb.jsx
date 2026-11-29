import { AlertCircle, Loader2, Mic } from 'lucide-react';
import { VOICE_STATES } from '../../hooks/useVoiceRecorder';
import { cn } from '../../utils/cn';

const BAR_FACTORS = [0.45, 0.8, 1, 0.72, 0.5];

/**
 * Custom BharatBiz AI animated voice orb & waveform component using teal, mint, and lavender tones.
 */
export function VoiceOrb({ voiceState, audioLevel = 0, onClick, disabled }) {
  const isListeningOrRecording =
    voiceState === VOICE_STATES.LISTENING ||
    voiceState === VOICE_STATES.RECORDING;
  const isProcessing =
    voiceState === VOICE_STATES.PROCESSING ||
    voiceState === VOICE_STATES.STOPPING;
  const isRequesting = voiceState === VOICE_STATES.REQUESTING_PERMISSION;
  const isError = voiceState === VOICE_STATES.ERROR;
  const isIdle = voiceState === VOICE_STATES.IDLE;

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || !isIdle}
        aria-label="Voice assistant microphone"
        className={cn(
          'relative flex h-24 w-24 items-center justify-center rounded-full transition-transform focus-visible:outline-primary',
          isIdle && 'cursor-pointer hover:scale-[1.03] active:scale-[0.98]',
          !isIdle && 'cursor-default'
        )}
      >
        {/* Outer lavender / mint halo */}
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-0 rounded-full transition-all',
            isListeningOrRecording && 'animate-voice-pulse bg-ai-accent ring-4 ring-primary/25',
            isRequesting && 'animate-voice-pulse bg-soft-mint',
            isProcessing && 'bg-ai-accent/80 ring-2 ring-primary/20',
            isError && 'bg-red-100',
            isIdle && 'bg-soft-mint'
          )}
        />

        {/* Middle mint ring */}
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-2.5 rounded-full transition-colors',
            isError ? 'bg-red-50' : 'bg-ai-accent/70'
          )}
        />

        {/* Core teal orb */}
        <span
          className={cn(
            'relative z-10 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-sm transition-colors',
            isError
              ? 'bg-error'
              : isListeningOrRecording
                ? 'bg-deep-teal'
                : 'bg-primary'
          )}
        >
          {isProcessing ? (
            <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
          ) : isError ? (
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          ) : (
            <Mic className="h-7 w-7" aria-hidden="true" />
          )}
        </span>
      </button>

      {/* Responsive waveform bars shown only while listening/recording */}
      {isListeningOrRecording && (
        <div
          aria-hidden="true"
          className="flex h-7 items-center justify-center gap-1.5"
        >
          {BAR_FACTORS.map((factor, idx) => {
            const dynamicHeight = Math.round(
              10 + Math.max(0.18, audioLevel) * 18 * factor
            );
            return (
              <span
                key={idx}
                style={{ height: `${dynamicHeight}px` }}
                className="w-1.5 rounded-full bg-primary transition-all duration-100"
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

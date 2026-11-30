import { useRef, useState } from 'react';
import { Mic, Paperclip, Send, Square, X } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

/**
 * WhatsApp-style chat input bar with Attachment button, text input,
 * small microphone button, and Send / Stop button.
 */
export function ChatComposer({
  onSend,
  onMicClick,
  onStop,
  isVoicePreviewActive = false,
  isSpeaking = false,
  disabled = false,
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const fileInputRef = useRef(null);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      setAttachmentName(file.name);
    }
    event.target.value = '';
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !attachmentName) return;

    onSend({
      text: trimmed || attachmentName,
      attachmentName: attachmentName || null,
    });
    setText('');
    setAttachmentName('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2 rounded-2xl border border-border-light bg-surface p-2.5 shadow-xs"
    >
      {attachmentName && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-warm-white px-3 py-1.5 text-sm">
          <span className="flex min-w-0 items-center gap-2 text-text-primary">
            <Paperclip className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate font-medium">{attachmentName}</span>
          </span>
          <button
            type="button"
            onClick={() => setAttachmentName('')}
            className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg text-text-secondary hover:bg-surface hover:text-text-primary cursor-pointer"
            aria-label={t('assistant.removeAttachment')}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5 sm:gap-2">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileChange}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border-light bg-warm-white text-text-primary transition-colors hover:bg-soft-mint/60 disabled:opacity-60 cursor-pointer sm:min-h-12 sm:min-w-12"
          aria-label={t('assistant.attachLabel')}
          title={t('assistant.attachLabel')}
        >
          <Paperclip className="h-5 w-5" aria-hidden="true" />
        </button>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
          placeholder={t('assistant.textPlaceholder')}
          aria-label={t('assistant.textPlaceholder')}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-border-light bg-warm-white px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/80 focus:bg-surface sm:min-h-12 sm:px-4 sm:py-2.5 sm:text-base"
        />

        <button
          type="button"
          onClick={onMicClick}
          disabled={disabled}
          className={cn(
            'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer sm:min-h-12 sm:min-w-12',
            isVoicePreviewActive
              ? 'border-primary bg-primary text-white'
              : 'border-border-light bg-warm-white text-primary hover:bg-soft-mint/60'
          )}
          aria-label={t('assistant.micSmallLabel')}
          title={t('assistant.micSmallLabel')}
        >
          <Mic className="h-5 w-5" aria-hidden="true" />
        </button>

        {(disabled || isVoicePreviewActive || isSpeaking) && onStop ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-error px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-error/90 cursor-pointer sm:min-h-12 sm:px-4 sm:py-2.5"
            aria-label={t('extra.stop')}
            title={t('extra.stop')}
          >
            <Square className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            <span className="hidden sm:inline">{t('extra.stop')}</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={disabled || (!text.trim() && !attachmentName)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer sm:min-h-12 sm:px-4 sm:py-2.5"
          >
            <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t('assistant.sendButton')}</span>
          </button>
        )}
      </div>
    </form>
  );
}

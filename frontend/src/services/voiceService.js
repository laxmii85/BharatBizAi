import apiClient from './apiClient';

/**
 * Isolated mock transcription service used until POST /api/voice/transcribe is connected.
 */
const mockVoiceAdapter = {
  async transcribe({ audioBlob, language, durationSeconds }) {
    await new Promise((resolve) => setTimeout(resolve, 800));

    if (!audioBlob || audioBlob.size === 0) {
      const emptyError = new Error('EMPTY_AUDIO');
      emptyError.code = 'EMPTY_AUDIO';
      throw emptyError;
    }

    const sampleTranscripts = {
      en: [
        'How much sales did we make today?',
        'Record an expense of 500 rupees for shop supplies.',
        'Which customers have pending payments?',
      ],
      hi: [
        'Aaj kitni sale hui aur kitna kharcha hua?',
        'Dukaan ke samaan ke liye 500 rupaye ka kharcha likho.',
        'Kis customer ka paisa baaki hai?',
      ],
      gu: [
        'Aaje ketlu vechan thayu ane ketlo kharch thayo?',
        'Dukan na saman mate 500 rupiya no kharch lakho.',
        'Kya grahak na paisa baki che?',
      ],
    };

    const pool = sampleTranscripts[language] || sampleTranscripts.en;
    const index = Math.max(0, durationSeconds) % pool.length;

    return {
      isMock: true,
      transcript: pool[index],
      language,
    };
  },
};

function getFileExtension(mimeType = '') {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('wav')) return 'wav';
  return 'webm';
}

function normalizeSupportedLanguage(lang, fallback = 'en') {
  const base = String(lang || '').toLowerCase().split('-')[0];
  if (base === 'ur') return 'hi';
  if (base === 'hi' || base === 'gu' || base === 'en') return base;
  return fallback;
}

/**
 * Voice transcription & TTS service layer.
 */
export const voiceService = {
  async transcribeAudio({ audioBlob, language = 'auto', durationSeconds = 0 }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_VOICE === 'true') {
      const extension = getFileExtension(audioBlob?.type);
      const formData = new FormData();
      formData.append('audio', audioBlob, `recording.${extension}`);
      formData.append('language', language || 'auto');

      const response = await apiClient.post('/voice/transcribe', formData, {
        headers: {
          // Override apiClient's default 'application/json'.
          // Setting to undefined lets Axios auto-set multipart/form-data with boundary from FormData.
          'Content-Type': undefined,
        },
        timeout: 120000, // 120s – Whisper CPU first-run / long clips can take >60s
      });

      const fallbackLang = language === 'auto' ? 'en' : language;
      return {
        isMock: false,
        transcript: response.data?.transcript || response.data?.text || '',
        language: normalizeSupportedLanguage(response.data?.language, fallbackLang),
      };
    }

    return mockVoiceAdapter.transcribe({
      audioBlob,
      language: language === 'auto' ? 'en' : language,
      durationSeconds,
    });
  },

  async synthesizeSpeech({ text, language = 'en' }) {
    const cleanText = (text || '').trim();
    if (!cleanText) return null;

    const normalizedLang = normalizeSupportedLanguage(language, 'en');
    const response = await apiClient.post(
      '/voice/tts',
      {
        text: cleanText,
        language: normalizedLang,
      },
      {
        responseType: 'blob',
        timeout: 30000,
      }
    );

    return response.data;
  },
};

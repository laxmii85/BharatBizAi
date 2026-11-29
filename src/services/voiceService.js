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

/**
 * Voice transcription service layer supporting multipart upload to POST /api/voice/transcribe.
 */
export const voiceService = {
  async transcribeAudio({ audioBlob, language = 'en', durationSeconds = 0 }) {
    if (import.meta.env.VITE_ENABLE_BACKEND_VOICE === 'true') {
      const extension = getFileExtension(audioBlob?.type);
      const formData = new FormData();
      formData.append('audio', audioBlob, `recording.${extension}`);
      formData.append('language', language);

      const response = await apiClient.post('/voice/transcribe', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 30000,
      });

      return {
        isMock: false,
        transcript: response.data?.transcript || response.data?.text || '',
        language: response.data?.language || language,
      };
    }

    return mockVoiceAdapter.transcribe({
      audioBlob,
      language,
      durationSeconds,
    });
  },
};

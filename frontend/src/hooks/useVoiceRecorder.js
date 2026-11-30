import { useCallback, useEffect, useRef, useState } from 'react';
import { voiceService } from '../services/voiceService';

export const VOICE_STATES = {
  IDLE: 'idle',
  REQUESTING_PERMISSION: 'requesting_permission',
  LISTENING: 'listening',
  RECORDING: 'recording',
  STOPPING: 'stopping',
  PROCESSING: 'processing',
  TRANSCRIPT_AVAILABLE: 'transcript_available',
  ERROR: 'error',
};

function getSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
}

function mapMediaErrorKey(err) {
  const name = err?.name || '';
  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
  ) {
    return 'voice.errors.permissionDenied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'voice.errors.noMicrophone';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'voice.errors.microphoneBusy';
  }
  if (err?.code === 'EMPTY_AUDIO') {
    return 'voice.errors.emptyAudio';
  }
  return 'voice.errors.recordingFailed';
}

/**
 * Encapsulates MediaRecorder lifecycle, audio level metering, timer,
 * friendly error mapping, and guaranteed resource cleanup.
 */
export function useVoiceRecorder({ language }) {
  const [voiceState, setVoiceState] = useState(VOICE_STATES.IDLE);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState(language || 'en');
  const [errorKey, setErrorKey] = useState('');

  useEffect(() => {
    if (language) {
      setDetectedLanguage(language);
    }
  }, [language]);

  const mediaStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioContextRef = useRef(null);
  const rafRef = useRef(null);
  const isCancelledRef = useRef(false);
  const isMountedRef = useRef(true);
  const durationRef = useRef(0);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');

  const releaseMediaResources = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {
        // Ignore close errors if already closed
      }
      audioContextRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }

    mediaRecorderRef.current = null;
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      isCancelledRef.current = true;
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors during unmount
        }
      }
      releaseMediaResources();
    };
  }, [releaseMediaResources]);

  const startAudioLevelMeter = useCallback((stream) => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const audioContext = new AudioCtx();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      audioContextRef.current = audioContext;

      const updateLevel = () => {
        if (!audioContextRef.current || !isMountedRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length / 255;
        setAudioLevel(Math.min(1, avg * 1.8));
        rafRef.current = requestAnimationFrame(updateLevel);
      };

      rafRef.current = requestAnimationFrame(updateLevel);
    } catch {
      // Fallback gracefully to CSS pulse if AudioContext cannot start
    }
  }, []);

  const startRecording = useCallback(async () => {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorKey('voice.errors.unsupported');
      setVoiceState(VOICE_STATES.ERROR);
      return;
    }

    isCancelledRef.current = false;
    setErrorKey('');
    setTranscript('');
    setDurationSeconds(0);
    durationRef.current = 0;
    chunksRef.current = [];
    setVoiceState(VOICE_STATES.REQUESTING_PERMISSION);

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorKey(mapMediaErrorKey(err));
      setVoiceState(VOICE_STATES.ERROR);
      return;
    }

    if (!isMountedRef.current || isCancelledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    mediaStreamRef.current = stream;
    setVoiceState(VOICE_STATES.LISTENING);

    try {
      const mimeType = getSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        releaseMediaResources();
        if (!isMountedRef.current) return;
        setErrorKey('voice.errors.recordingFailed');
        setVoiceState(VOICE_STATES.ERROR);
      };

      recorder.onstart = () => {
        if (!isMountedRef.current) return;
        setVoiceState(VOICE_STATES.RECORDING);
        startAudioLevelMeter(stream);
        liveTranscriptRef.current = '';

        // Start browser SpeechRecognition in parallel for fast, accurate Hindi/Gujarati/English
        const SpeechRec =
          typeof window !== 'undefined' &&
          (window.SpeechRecognition || window.webkitSpeechRecognition);
        if (SpeechRec) {
          try {
            const rec = new SpeechRec();
            rec.lang =
              language === 'gu' ? 'gu-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
            rec.continuous = true;
            rec.interimResults = true;
            rec.onresult = (event) => {
              let full = '';
              for (let i = 0; i < event.results.length; i += 1) {
                full += event.results[i][0].transcript + ' ';
              }
              liveTranscriptRef.current = full.trim();
            };
            rec.onerror = () => {
              // Ignore browser STT error; Faster-Whisper backend will handle fallback
            };
            rec.start();
            recognitionRef.current = rec;
          } catch {
            recognitionRef.current = null;
          }
        }

        timerRef.current = setInterval(() => {
          durationRef.current += 1;
          setDurationSeconds(durationRef.current);
        }, 1000);
      };

      recorder.onstop = async () => {
        const recordedChunks = chunksRef.current;
        const recordedDuration = durationRef.current;
        const recorderType = recorder.mimeType || mimeType || 'audio/webm';
        const instantText = (liveTranscriptRef.current || '').trim();
        releaseMediaResources();

        if (!isMountedRef.current) return;

        if (isCancelledRef.current) {
          chunksRef.current = [];
          setVoiceState(VOICE_STATES.IDLE);
          return;
        }

        if (instantText) {
          chunksRef.current = [];
          setTranscript(instantText);
          setDetectedLanguage(language || 'en');
          setVoiceState(VOICE_STATES.TRANSCRIPT_AVAILABLE);
          return;
        }

        const audioBlob = new Blob(recordedChunks, { type: recorderType });
        chunksRef.current = [];

        if (!audioBlob.size) {
          setErrorKey('voice.errors.emptyAudio');
          setVoiceState(VOICE_STATES.ERROR);
          return;
        }

        setVoiceState(VOICE_STATES.PROCESSING);
        try {
          const result = await voiceService.transcribeAudio({
            audioBlob,
            language: language || 'en',
            durationSeconds: recordedDuration,
          });
          if (!isMountedRef.current) return;

          const text = (result.transcript || '').trim();
          if (!text) {
            setErrorKey('voice.errors.emptyTranscript');
            setVoiceState(VOICE_STATES.ERROR);
            return;
          }

          setTranscript(text);
          setDetectedLanguage(language || result.language || 'en');
          setVoiceState(VOICE_STATES.TRANSCRIPT_AVAILABLE);
        } catch (err) {
          if (!isMountedRef.current) return;
          setErrorKey(
            err?.code === 'EMPTY_AUDIO'
              ? 'voice.errors.emptyAudio'
              : err?.status === 422
                ? 'voice.errors.emptyTranscript'
                : 'voice.errors.transcriptionFailed'
          );
          setVoiceState(VOICE_STATES.ERROR);
        }
      };

      recorder.start(250);
    } catch {
      releaseMediaResources();
      if (!isMountedRef.current) return;
      setErrorKey('voice.errors.recordingFailed');
      setVoiceState(VOICE_STATES.ERROR);
    }
  }, [language, releaseMediaResources, startAudioLevelMeter]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      releaseMediaResources();
      setVoiceState(VOICE_STATES.IDLE);
      return;
    }

    setVoiceState(VOICE_STATES.STOPPING);
    try {
      recorder.stop();
    } catch {
      releaseMediaResources();
      setErrorKey('voice.errors.recordingFailed');
      setVoiceState(VOICE_STATES.ERROR);
    }
  }, [releaseMediaResources]);

  const cancelRecording = useCallback(() => {
    isCancelledRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        releaseMediaResources();
      }
    } else {
      releaseMediaResources();
    }
    chunksRef.current = [];
    setTranscript('');
    setErrorKey('');
    setDurationSeconds(0);
    setVoiceState(VOICE_STATES.IDLE);
  }, [releaseMediaResources]);

  const resetVoice = useCallback(() => {
    setTranscript('');
    setErrorKey('');
    setDurationSeconds(0);
    setVoiceState(VOICE_STATES.IDLE);
  }, []);

  return {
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
  };
}

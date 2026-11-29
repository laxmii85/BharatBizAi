import { useCallback } from 'react';
import { useAppStore } from '../store/useAppStore';
import { translations } from './translations';

/**
 * Lightweight translation hook reading current language from Zustand store.
 */
export function useTranslation() {
  const language = useAppStore((state) => state.language);
  const setLanguage = useAppStore((state) => state.setLanguage);

  const t = useCallback(
    (path) => {
      const keys = path.split('.');
      let current = translations[language] || translations.en;
      for (const key of keys) {
        if (current && typeof current === 'object' && key in current) {
          current = current[key];
        } else {
          // Fallback to English if a key is missing
          let fallback = translations.en;
          for (const fbKey of keys) {
            fallback = fallback?.[fbKey];
          }
          return fallback ?? path;
        }
      }
      return current;
    },
    [language]
  );

  return { t, language, setLanguage };
}

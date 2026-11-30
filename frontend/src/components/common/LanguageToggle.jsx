import { Globe } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { SUPPORTED_LANGUAGES } from '../../utils/constants';
import { cn } from '../../utils/cn';

/**
 * Shared EN / HI language switcher with large touch targets.
 */
export function LanguageToggle({ className }) {
  const { t, language, setLanguage } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('header.languageLabel')}
      className={cn(
        'flex items-center rounded-xl border border-border-light bg-warm-white p-1',
        className
      )}
    >
      <Globe
        className="mx-1.5 hidden h-4 w-4 text-text-secondary sm:block"
        aria-hidden="true"
      />
      {SUPPORTED_LANGUAGES.map((lang) => (
        <button
          key={lang.code}
          type="button"
          onClick={() => setLanguage(lang.code)}
          className={cn(
            'min-h-9 rounded-lg px-2 py-1 text-xs font-semibold transition-colors cursor-pointer sm:px-2.5 sm:text-sm',
            language === lang.code
              ? 'bg-primary text-white'
              : 'text-text-secondary hover:text-text-primary'
          )}
          aria-pressed={language === lang.code}
        >
          <span className="sm:hidden">{lang.shortLabel}</span>
          <span className="hidden sm:inline">{lang.label}</span>
        </button>
      ))}
    </div>
  );
}

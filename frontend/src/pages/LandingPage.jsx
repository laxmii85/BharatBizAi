import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Hand,
  MessageSquareText,
  Mic,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
} from 'lucide-react';
import { Button, Card, LanguageToggle } from '../components/common';
import { useAuthStore } from '../store/useAuthStore';
import { useTranslation } from '../i18n/useTranslation';
import { AUTH_STATUS, ROUTES } from '../utils/constants';

/**
 * Clean welcome page with mobile registration/login and Continue as Guest options.
 */
export function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const authStatus = useAuthStore((state) => state.authStatus);
  const enterGuestMode = useAuthStore((state) => state.enterGuestMode);

  const handleContinueAsGuest = () => {
    enterGuestMode();
    navigate(ROUTES.ASSISTANT);
  };

  const features = [
    {
      icon: MessageSquareText,
      title: t('landing.featureVoiceTitle'),
      description: t('landing.featureVoiceDesc'),
    },
    {
      icon: ShieldCheck,
      title: t('landing.featureSimpleTitle'),
      description: t('landing.featureSimpleDesc'),
    },
    {
      icon: Hand,
      title: t('landing.featureAllInOneTitle'),
      description: t('landing.featureAllInOneDesc'),
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-warm-white text-text-primary">
      <header className="border-b border-border-light bg-surface">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:min-h-18 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white sm:h-11 sm:w-11">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold leading-tight text-deep-teal sm:text-lg">
                {t('brandName')}
              </p>
              <p className="hidden truncate text-xs text-text-secondary sm:block">{t('brandTagline')}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <LanguageToggle />
            {authStatus === AUTH_STATUS.REGISTERED && (
              <Link to={ROUTES.ASSISTANT} className="hidden sm:inline-flex">
                <Button size="md" rightIcon={ArrowRight}>
                  {t('landing.continueAssistant')}
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-16">
        <div className="max-w-3xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-soft-mint px-4 py-1.5 text-sm font-semibold text-deep-teal">
            <Mic className="h-4 w-4" aria-hidden="true" />
            {t('landing.badge')}
          </span>

          <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-5xl sm:leading-tight">
            {t('landing.title')}
          </h1>

          <p className="text-lg text-text-secondary sm:text-xl">
            {t('landing.subtitle')}
          </p>

          {authStatus === AUTH_STATUS.REGISTERED ? (
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <Link to={ROUTES.ASSISTANT}>
                <Button size="lg" leftIcon={Mic} rightIcon={ArrowRight} fullWidth>
                  {t('landing.continueAssistant')}
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link to={ROUTES.LOGIN} className="sm:w-auto">
                  <Button
                    size="lg"
                    leftIcon={Smartphone}
                    rightIcon={ArrowRight}
                    fullWidth
                  >
                    {t('landing.loginCta')}
                  </Button>
                </Link>

                <Button
                  variant="secondary"
                  size="lg"
                  leftIcon={User}
                  onClick={handleContinueAsGuest}
                >
                  {t('landing.guestCta')}
                </Button>
              </div>
              <p className="text-sm text-text-secondary">
                {t('landing.guestNote')}
              </p>
            </div>
          )}
        </div>

        <section
          aria-label="Key highlights"
          className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} padding="md">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold text-text-primary">
                  {feature.title}
                </h2>
                <p className="mt-1.5 text-base text-text-secondary">
                  {feature.description}
                </p>
              </Card>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-border-light bg-surface py-5">
        <div className="mx-auto max-w-6xl px-4 text-center text-sm text-text-secondary sm:px-6">
          {t('landing.footerNote')}
        </div>
      </footer>
    </div>
  );
}

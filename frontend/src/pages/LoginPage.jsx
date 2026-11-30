import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Smartphone, Sparkles, User } from 'lucide-react';
import { Button, Card, Input, LanguageToggle } from '../components/common';
import { authService } from '../services/authService';
import { useAuthStore } from '../store/useAuthStore';
import { useTranslation } from '../i18n/useTranslation';
import { INDIA_COUNTRY_CODE, ROUTES } from '../utils/constants';
import {
  sanitizeIndianMobile,
  validateFullName,
  validateIndianMobile,
} from '../utils/validation';
import { cn } from '../utils/cn';

/**
 * Unified mobile registration and login screen (no password).
 */
export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mobileInputId = useId();

  const pendingAuth = useAuthStore((state) => state.pendingAuth);
  const setPendingAuth = useAuthStore((state) => state.setPendingAuth);
  const enterGuestMode = useAuthStore((state) => state.enterGuestMode);

  const [fullName, setFullName] = useState(pendingAuth?.fullName || '');
  const [mobileDigits, setMobileDigits] = useState(
    pendingAuth?.mobileDigits || ''
  );
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleMobileChange = (event) => {
    const cleaned = sanitizeIndianMobile(event.target.value);
    setMobileDigits(cleaned);
    if (errors.mobile) {
      setErrors((prev) => ({ ...prev, mobile: undefined }));
    }
  };

  const handleNameChange = (event) => {
    setFullName(event.target.value);
    if (errors.fullName) {
      setErrors((prev) => ({ ...prev, fullName: undefined }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const mobileCheck = validateIndianMobile(mobileDigits);
    const trimmedName = fullName.trim();
    const nameCheck = trimmedName ? validateFullName(trimmedName) : null;

    if (!mobileCheck.valid || (nameCheck && !nameCheck.valid)) {
      setErrors({
        fullName:
          nameCheck && !nameCheck.valid ? t(nameCheck.errorKey) : undefined,
        mobile: mobileCheck.valid ? undefined : t(mobileCheck.errorKey),
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const challenge = await authService.requestOtp({
        fullName: nameCheck ? nameCheck.value : '',
        mobileDigits: mobileCheck.digits,
      });

      // Only require full name for first-time registration when not already saved on backend
      if (challenge.isExistingUser === false && !trimmedName) {
        const requiredCheck = validateFullName('');
        setErrors({
          fullName: t(requiredCheck.errorKey),
        });
        return;
      }

      setPendingAuth(challenge);
      navigate(ROUTES.VERIFY_OTP);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestContinue = () => {
    enterGuestMode();
    navigate(ROUTES.ASSISTANT);
  };

  const handleDemoLogin = async () => {
    setIsSubmitting(true);
    try {
      const challenge = await authService.requestOtp({
        fullName: 'Amit Patel',
        mobileDigits: '9900112233',
      });
      setPendingAuth(challenge);
      navigate(ROUTES.VERIFY_OTP);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-warm-white text-text-primary">
      <header className="border-b border-border-light bg-surface">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <Link
            to={ROUTES.LANDING}
            className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-semibold text-text-primary hover:bg-warm-white sm:gap-2 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('auth.backToWelcome')}</span>
          </Link>

          <LanguageToggle className="shrink-0" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <Card padding="lg">
          <div className="mb-6 space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-deep-teal">
                {t('auth.loginBadge')}
              </span>
            </div>

            <h1 className="pt-1 text-2xl font-bold text-text-primary">
              {t('auth.loginTitle')}
            </h1>
            <p className="text-base text-text-secondary">
              {t('auth.loginSubtitle')}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <Input
              label={t('auth.fullNameLabel')}
              placeholder={t('auth.fullNamePlaceholder')}
              leftIcon={User}
              value={fullName}
              onChange={handleNameChange}
              error={errors.fullName}
              autoComplete="name"
            />

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={mobileInputId}
                className="text-sm font-semibold text-text-primary"
              >
                {t('auth.mobileLabel')}
              </label>

              <div className="flex items-stretch gap-2">
                <div
                  className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-border-light bg-warm-white px-3.5 text-base font-semibold text-deep-teal"
                  aria-hidden="true"
                >
                  <Smartphone className="h-4 w-4 text-primary" />
                  <span>{INDIA_COUNTRY_CODE}</span>
                </div>

                <input
                  id={mobileInputId}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={mobileDigits}
                  onChange={handleMobileChange}
                  placeholder={t('auth.mobilePlaceholder')}
                  aria-invalid={Boolean(errors.mobile)}
                  className={cn(
                    'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base font-medium tracking-wide text-text-primary placeholder:text-text-secondary/80 transition-colors',
                    errors.mobile
                      ? 'border-error focus-visible:outline-error'
                      : 'border-border-light hover:border-text-secondary/50'
                  )}
                />
              </div>

              {errors.mobile ? (
                <p className="text-sm font-medium text-error" role="alert">
                  {errors.mobile}
                </p>
              ) : (
                <p className="text-sm text-text-secondary">
                  {t('auth.mobileHint')}
                </p>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={isSubmitting}
              rightIcon={ArrowRight}
            >
              {isSubmitting
                ? t('auth.generatingOtp')
                : t('auth.generateOtpButton')}
            </Button>
          </form>

          <div className="mt-6 space-y-2.5 border-t border-border-light pt-5 text-center">
            <Button
              variant="secondary"
              size="md"
              leftIcon={Smartphone}
              onClick={handleDemoLogin}
              disabled={isSubmitting}
              fullWidth
            >
              Demo Store Sign-In (Shreeji General Store)
            </Button>
            <Button
              variant="ghost"
              size="md"
              leftIcon={User}
              onClick={handleGuestContinue}
              fullWidth
            >
              {t('auth.orContinueGuest')}
            </Button>
          </div>
        </Card>
      </main>
    </div>
  );
}

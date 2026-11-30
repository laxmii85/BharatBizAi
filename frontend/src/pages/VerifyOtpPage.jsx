import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { Button, Card, Input, LanguageToggle } from '../components/common';
import { authService } from '../services/authService';
import { useAuthStore } from '../store/useAuthStore';
import { useToast } from '../hooks/useToast';
import { useTranslation } from '../i18n/useTranslation';
import {
  OTP_LENGTH,
  OTP_RESEND_SECONDS,
  ROUTES,
} from '../utils/constants';
import { sanitizeOtp, validateOtpFormat } from '../utils/validation';

/**
 * OTP verification screen with demo OTP preview, countdown resend, and error/success states.
 */
export function VerifyOtpPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const pendingAuth = useAuthStore((state) => state.pendingAuth);
  const setPendingAuth = useAuthStore((state) => state.setPendingAuth);
  const completeRegisteredLogin = useAuthStore(
    (state) => state.completeRegisteredLogin
  );

  const [otpInput, setOtpInput] = useState('');
  const [countdown, setCountdown] = useState(OTP_RESEND_SECONDS);
  const [errorMessage, setErrorMessage] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  useEffect(() => {
    if (countdown <= 0 || isVerified) return undefined;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown, isVerified]);

  if (!pendingAuth && !isVerified) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  const handleOtpChange = (event) => {
    setOtpInput(sanitizeOtp(event.target.value));
    if (errorMessage) {
      setErrorMessage('');
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    if (!pendingAuth || isVerified) return;

    if (pendingAuth.expiresAt && Date.now() > pendingAuth.expiresAt) {
      setErrorMessage(t('auth.errors.otpExpired'));
      return;
    }

    const otpCheck = validateOtpFormat(otpInput);
    if (!otpCheck.valid) {
      setErrorMessage(t(otpCheck.errorKey));
      return;
    }

    setIsVerifying(true);
    setErrorMessage('');
    try {
      const result = await authService.verifyOtp({
        enteredOtp: otpCheck.value,
        expectedOtp: pendingAuth.demoOtp,
        fullName: pendingAuth.fullName,
        phone: pendingAuth.phone,
        mobileDigits: pendingAuth.mobileDigits,
      });

      setIsVerified(true);
      setTimeout(() => {
        completeRegisteredLogin(result.user, result.token);
        navigate(ROUTES.ASSISTANT, { replace: true });
      }, 700);
    } catch {
      setErrorMessage(t('auth.errors.otpIncorrect'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!pendingAuth || countdown > 0 || isResending || isVerified) return;

    setIsResending(true);
    setErrorMessage('');
    setOtpInput('');
    try {
      const nextChallenge = await authService.requestOtp({
        fullName: pendingAuth.fullName,
        mobileDigits: pendingAuth.mobileDigits,
      });
      setPendingAuth(nextChallenge);
      setCountdown(OTP_RESEND_SECONDS);
      showToast({
        type: 'info',
        title: t('auth.resendOtp'),
        message: t('auth.otpResentToast'),
      });
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-warm-white text-text-primary">
      <header className="border-b border-border-light bg-surface">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-semibold text-text-primary hover:bg-warm-white sm:gap-2 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('auth.editMobile')}</span>
          </Link>

          <LanguageToggle className="shrink-0" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <Card padding="lg">
          <div className="mb-5 space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-deep-teal">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {t('auth.otpBadge')}
            </span>

            <h1 className="text-2xl font-bold text-text-primary">
              {t('auth.otpTitle')}
            </h1>

            {pendingAuth && (
              <p className="text-base text-text-secondary">
                {t('auth.otpSentTo')}{' '}
                <span className="font-semibold text-text-primary">
                  {pendingAuth.phone}
                </span>
              </p>
            )}
          </div>

          {/* Prototype Demo OTP Display Box */}
          {pendingAuth?.demoOtp && !isVerified && (
            <div
              role="note"
              className="mb-5 rounded-2xl border border-primary/30 bg-soft-mint/70 p-4"
            >
              <p className="text-sm font-semibold text-deep-teal">
                {t('auth.demoOtpTitle')}
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                {t('auth.demoOtpHint')}
              </p>
              <p className="mt-2 inline-block rounded-xl bg-surface px-4 py-2 font-mono text-2xl font-bold tracking-[0.25em] text-deep-teal border border-primary/25">
                {pendingAuth.demoOtp}
              </p>
            </div>
          )}

          {/* Success state */}
          {isVerified ? (
            <div
              role="status"
              className="flex flex-col items-center gap-3 rounded-2xl border border-success/30 bg-soft-mint/50 p-6 text-center"
            >
              <CheckCircle2
                className="h-12 w-12 text-success"
                aria-hidden="true"
              />
              <h2 className="text-xl font-bold text-text-primary">
                {t('auth.otpSuccessTitle')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('auth.otpSuccessDesc')}
              </p>
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-5" noValidate>
              <Input
                label={t('auth.otpLabel')}
                placeholder={t('auth.otpPlaceholder')}
                type="tel"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={OTP_LENGTH}
                value={otpInput}
                onChange={handleOtpChange}
                className="text-center font-mono text-2xl font-bold tracking-[0.35em]"
              />

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-error/30 bg-red-50 px-3.5 py-3 text-sm font-medium text-error"
                >
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={isVerifying}
              >
                {isVerifying
                  ? t('auth.verifyingButton')
                  : t('auth.verifyButton')}
              </Button>

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={RefreshCw}
                  onClick={handleResend}
                  disabled={countdown > 0 || isResending}
                  loading={isResending}
                >
                  {countdown > 0
                    ? `${t('auth.resendCountdown')} ${countdown}${t('auth.secondsShort')}`
                    : t('auth.resendOtp')}
                </Button>

                <Link to={ROUTES.LOGIN} className="sm:shrink-0">
                  <Button variant="ghost" size="md" fullWidth>
                    {t('auth.editMobile')}
                  </Button>
                </Link>
              </div>
            </form>
          )}
        </Card>
      </main>
    </div>
  );
}

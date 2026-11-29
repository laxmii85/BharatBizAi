import { useEffect, useId, useState } from 'react';
import { AlertCircle, RefreshCw, Smartphone } from 'lucide-react';
import { Button, Input, Modal } from '../common';
import { authService } from '../../services/authService';
import { useAuthStore } from '../../store/useAuthStore';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';
import {
  INDIA_COUNTRY_CODE,
  OTP_LENGTH,
  OTP_RESEND_SECONDS,
} from '../../utils/constants';
import {
  sanitizeIndianMobile,
  sanitizeOtp,
  validateIndianMobile,
  validateOtpFormat,
} from '../../utils/validation';
import { cn } from '../../utils/cn';

/**
 * Two-step OTP verification modal for changing a registered user's mobile number.
 * Ensures the registered mobile number is never updated without OTP verification.
 */
export function ChangeMobileModal({ isOpen, onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const mobileId = useId();

  const user = useAuthStore((state) => state.user);
  const updateUserMobile = useAuthStore((state) => state.updateUserMobile);

  const [step, setStep] = useState('enter_mobile');
  const [newMobileDigits, setNewMobileDigits] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [countdown, setCountdown] = useState(OTP_RESEND_SECONDS);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep('enter_mobile');
      setNewMobileDigits('');
      setChallenge(null);
      setOtpInput('');
      setCountdown(OTP_RESEND_SECONDS);
      setError('');
      setIsLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (step !== 'verify_otp' || countdown <= 0) return undefined;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, countdown]);

  const handleRequestOtp = async (event) => {
    event.preventDefault();
    const check = validateIndianMobile(newMobileDigits);
    if (!check.valid) {
      setError(t(check.errorKey));
      return;
    }

    if (check.digits === user?.mobileDigits) {
      setError(t('auth.errors.mobileSameAsCurrent'));
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const nextChallenge = await authService.requestOtp({
        fullName: user?.fullName || '',
        mobileDigits: check.digits,
      });
      setChallenge(nextChallenge);
      setOtpInput('');
      setCountdown(OTP_RESEND_SECONDS);
      setStep('verify_otp');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (!challenge || countdown > 0 || isLoading) return;
    setIsLoading(true);
    setError('');
    setOtpInput('');
    try {
      const nextChallenge = await authService.requestOtp({
        fullName: user?.fullName || '',
        mobileDigits: challenge.mobileDigits,
      });
      setChallenge(nextChallenge);
      setCountdown(OTP_RESEND_SECONDS);
      showToast({
        type: 'info',
        title: t('auth.resendOtp'),
        message: t('auth.otpResentToast'),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    if (!challenge) return;

    const otpCheck = validateOtpFormat(otpInput);
    if (!otpCheck.valid) {
      setError(t(otpCheck.errorKey));
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const result = await authService.verifyOtp({
        enteredOtp: otpCheck.value,
        expectedOtp: challenge.demoOtp,
        fullName: user?.fullName || '',
        phone: challenge.phone,
        mobileDigits: challenge.mobileDigits,
      });

      updateUserMobile({
        phone: result.user.phone,
        mobileDigits: result.user.mobileDigits,
      });

      showToast({
        type: 'success',
        title: t('auth.otpSuccessTitle'),
        message: t('profile.mobileUpdatedToast'),
      });
      onClose();
    } catch {
      setError(t('auth.errors.otpIncorrect'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('profile.changeMobileModalTitle')}
      description={t('profile.changeMobileModalDesc')}
      closeLabel={t('common.close')}
    >
      {step === 'enter_mobile' ? (
        <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={mobileId}
              className="text-sm font-semibold text-text-primary"
            >
              {t('profile.newMobileLabel')}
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
                id={mobileId}
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={newMobileDigits}
                onChange={(e) => {
                  setNewMobileDigits(sanitizeIndianMobile(e.target.value));
                  if (error) setError('');
                }}
                placeholder={t('auth.mobilePlaceholder')}
                className={cn(
                  'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-text-primary',
                  error ? 'border-error' : 'border-border-light'
                )}
              />
            </div>
            {error && (
              <p className="text-sm font-medium text-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={isLoading}>
              {t('profile.sendOtpButton')}
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
          {challenge?.demoOtp && (
            <div className="rounded-xl border border-primary/30 bg-soft-mint/70 p-3.5">
              <p className="text-xs font-semibold text-deep-teal">
                {t('auth.demoOtpTitle')}
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                {t('auth.otpSentTo')} <strong>{challenge.phone}</strong>
              </p>
              <p className="mt-2 inline-block rounded-lg bg-surface px-3 py-1 font-mono text-xl font-bold tracking-[0.2em] text-deep-teal border border-primary/25">
                {challenge.demoOtp}
              </p>
            </div>
          )}

          <Input
            label={t('auth.otpLabel')}
            placeholder={t('auth.otpPlaceholder')}
            type="tel"
            inputMode="numeric"
            maxLength={OTP_LENGTH}
            value={otpInput}
            onChange={(e) => {
              setOtpInput(sanitizeOtp(e.target.value));
              if (error) setError('');
            }}
            className="text-center font-mono text-xl font-bold tracking-[0.3em]"
          />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-error/30 bg-red-50 px-3 py-2.5 text-sm font-medium text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              leftIcon={RefreshCw}
              onClick={handleResend}
              disabled={countdown > 0 || isLoading}
            >
              {countdown > 0
                ? `${t('auth.resendCountdown')} ${countdown}${t('auth.secondsShort')}`
                : t('auth.resendOtp')}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStep('enter_mobile');
                setError('');
              }}
            >
              {t('auth.editMobile')}
            </Button>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border-light pt-3 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={isLoading}>
              {t('profile.verifyAndUpdateButton')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

import { Link } from 'react-router-dom';
import { Lock, Mic, Smartphone } from 'lucide-react';
import { Button, Card } from '../common';
import { useTranslation } from '../../i18n/useTranslation';
import { ROUTES } from '../../utils/constants';

/**
 * Friendly prompt shown when a Guest user navigates to a protected business route.
 */
export function GuestRestrictedPrompt() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto max-w-xl py-6">
      <Card padding="lg" className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-soft-mint text-deep-teal">
          <Lock className="h-7 w-7" aria-hidden="true" />
        </div>

        <span className="inline-flex items-center rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-deep-teal">
          {t('guest.restrictedBadge')}
        </span>

        <h2 className="mt-3 text-2xl font-bold text-text-primary">
          {t('guest.restrictedTitle')}
        </h2>

        <p className="mt-2 text-base text-text-secondary">
          {t('guest.restrictedDesc')}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link to={ROUTES.LOGIN}>
            <Button size="lg" leftIcon={Smartphone} fullWidth>
              {t('guest.restrictedPrimaryAction')}
            </Button>
          </Link>

          <Link to={ROUTES.ASSISTANT}>
            <Button variant="outline" size="lg" leftIcon={Mic} fullWidth>
              {t('guest.restrictedSecondaryAction')}
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

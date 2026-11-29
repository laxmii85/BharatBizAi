import { Link } from 'react-router-dom';
import { Building2, Mic, Settings, UserCog } from 'lucide-react';
import { Button, Card, LanguageToggle } from '../components/common';
import { useProfileStore } from '../store/useProfileStore';
import { useTranslation } from '../i18n/useTranslation';
import { ROUTES } from '../utils/constants';

/**
 * Settings screen providing quick access to language preference and profile management.
 */
export function SettingsPage() {
  const { t } = useTranslation();
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );
  const openBusinessProfile = useProfileStore(
    (state) => state.openBusinessProfile
  );

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <Settings className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary">
                {t('nav.settings')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('profile.settingsSectionDesc')}
              </p>
            </div>
          </div>

          <Link to={ROUTES.ASSISTANT} className="shrink-0">
            <Button variant="outline" leftIcon={Mic}>
              {t('common.openAssistant')}
            </Button>
          </Link>
        </div>
      </Card>

      <Card
        title={t('profile.settingsSectionTitle')}
        subtitle={t('profile.settingsSectionDesc')}
      >
        <LanguageToggle />
      </Card>

      <Card title={t('profile.badge')}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link to={ROUTES.PROFILE}>
            <Button variant="outline" leftIcon={UserCog} fullWidth>
              {t('profileDropdown.manageProfile')}
            </Button>
          </Link>

          <Button
            variant="secondary"
            leftIcon={Building2}
            onClick={openBusinessProfile}
          >
            {isBusinessProfileComplete
              ? t('profileDropdown.editBusinessProfile')
              : t('profileDropdown.completeBusinessProfile')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Mic,
  Smartphone,
  User,
} from 'lucide-react';
import { Button, Card, Input, LanguageToggle } from '../components/common';
import { ChangeMobileModal } from '../components/profile';
import { profileService } from '../services/profileService';
import { useAuthStore } from '../store/useAuthStore';
import { useProfileStore } from '../store/useProfileStore';
import { useToast } from '../hooks/useToast';
import { useTranslation } from '../i18n/useTranslation';
import { INDIA_COUNTRY_CODE, ROUTES } from '../utils/constants';
import { validateFullName } from '../utils/validation';

/**
 * Manage Profile & Business Profile page for registered users.
 */
export function ProfilePage() {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const user = useAuthStore((state) => state.user);
  const updateUserName = useAuthStore((state) => state.updateUserName);

  const businessProfile = useProfileStore((state) => state.businessProfile);
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );
  const openBusinessProfile = useProfileStore(
    (state) => state.openBusinessProfile
  );

  const [nameInput, setNameInput] = useState(user?.fullName || '');
  const [nameError, setNameError] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);

  useEffect(() => {
    setNameInput(user?.fullName || '');
  }, [user?.fullName]);

  const handleSaveName = async (event) => {
    event.preventDefault();
    const check = validateFullName(nameInput);
    if (!check.valid) {
      setNameError(t(check.errorKey));
      return;
    }

    setIsSavingName(true);
    setNameError('');
    try {
      const savedName = await profileService.updateUserName(check.value);
      updateUserName(savedName);
      showToast({
        type: 'success',
        title: t('profile.userSectionTitle'),
        message: t('profile.nameUpdatedToast'),
      });
    } finally {
      setIsSavingName(false);
    }
  };

  const categoryLabel = businessProfile?.category
    ? businessProfile.category === 'other'
      ? businessProfile.customCategory || t('businessProfile.categories.other')
      : t(`businessProfile.categories.${businessProfile.category}`)
    : t('profile.notProvided');

  const locationSummary = [
    businessProfile?.address,
    businessProfile?.city,
    businessProfile?.state,
    businessProfile?.pinCode,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-6">
      {/* Overview Header */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-deep-teal">
                  {t('profile.badge')}
                </span>
                {isBusinessProfileComplete ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-soft-mint px-3 py-1 text-xs font-semibold text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('profileDropdown.statusComplete')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-amber-50 px-3 py-1 text-xs font-semibold text-warning">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('profileDropdown.statusIncomplete')}
                  </span>
                )}
              </div>

              <h2 className="text-2xl font-bold text-text-primary">
                {businessProfile?.businessName || t('profile.title')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('profile.subtitle')}
              </p>
            </div>
          </div>

          <Link to={ROUTES.ASSISTANT} className="shrink-0">
            <Button variant="outline" leftIcon={Mic}>
              {t('profile.backToAssistant')}
            </Button>
          </Link>
        </div>
      </Card>

      {/* Account Details: Edit Name & Mobile via OTP */}
      <Card
        title={t('profile.userSectionTitle')}
        subtitle={t('profile.userSectionDesc')}
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveName} className="space-y-3" noValidate>
            <Input
              label={t('auth.fullNameLabel')}
              leftIcon={User}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (nameError) setNameError('');
              }}
              error={nameError}
            />
            <Button type="submit" size="md" loading={isSavingName}>
              {t('profile.saveNameButton')}
            </Button>
          </form>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border-light bg-warm-white p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-text-secondary">
                {t('profile.signedInAs')}
              </p>
              <p className="flex items-center gap-2 text-lg font-bold text-text-primary">
                <Smartphone className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>{user?.phone}</span>
              </p>
            </div>
            <div>
              <Button
                variant="outline"
                size="md"
                leftIcon={Edit3}
                onClick={() => setIsMobileModalOpen(true)}
              >
                {t('profile.changeMobileButton')}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Business Profile Completion / Summary */}
      <Card
        title={t('profile.businessSectionTitle')}
        headerAction={
          <Button
            size="md"
            variant={isBusinessProfileComplete ? 'outline' : 'primary'}
            leftIcon={Building2}
            onClick={openBusinessProfile}
          >
            {isBusinessProfileComplete
              ? t('profileDropdown.editBusinessProfile')
              : t('profileDropdown.completeBusinessProfile')}
          </Button>
        }
      >
        {!isBusinessProfileComplete || !businessProfile ? (
          <div className="rounded-xl border border-dashed border-border-light bg-warm-white p-5">
            <h3 className="text-base font-bold text-text-primary">
              {t('profile.businessIncompleteTitle')}
            </h3>
            <p className="mt-1 text-base text-text-secondary">
              {t('profile.businessIncompleteDesc')}
            </p>
          </div>
        ) : (
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.businessName')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {businessProfile.businessName}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.category')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {categoryLabel}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.businessType')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {t(`businessProfile.types.${businessProfile.businessType}`)}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.businessSize')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {businessProfile.businessSize
                  ? t(`businessProfile.sizes.${businessProfile.businessSize}`)
                  : t('profile.notProvided')}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.gstin')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {businessProfile.noGstin
                  ? t('businessProfile.fields.noGstin')
                  : businessProfile.gstin || t('profile.notProvided')}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.businessContact')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {businessProfile.businessContact
                  ? `${INDIA_COUNTRY_CODE} ${businessProfile.businessContact}`
                  : t('profile.notProvided')}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.preferredLanguage')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {t(`businessProfile.languages.${businessProfile.preferredLanguage}`)}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.yearsInBusiness')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {businessProfile.yearsInBusiness || t('profile.notProvided')}
              </dd>
            </div>

            <div className="rounded-xl bg-warm-white p-3.5 sm:col-span-2 lg:col-span-1">
              <dt className="text-xs font-semibold text-text-secondary uppercase">
                {t('businessProfile.fields.city')}
              </dt>
              <dd className="mt-1 text-base font-semibold text-text-primary">
                {locationSummary || t('profile.notProvided')}
              </dd>
            </div>

            {businessProfile.description && (
              <div className="rounded-xl bg-warm-white p-3.5 sm:col-span-2 lg:col-span-3">
                <dt className="text-xs font-semibold text-text-secondary uppercase">
                  {t('businessProfile.fields.description')}
                </dt>
                <dd className="mt-1 text-base text-text-primary">
                  {businessProfile.description}
                </dd>
              </div>
            )}
          </dl>
        )}
      </Card>

      {/* Settings & Language Preference */}
      <Card
        id="settings"
        title={t('profile.settingsSectionTitle')}
        subtitle={t('profile.settingsSectionDesc')}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <LanguageToggle />
        </div>
      </Card>

      <ChangeMobileModal
        isOpen={isMobileModalOpen}
        onClose={() => setIsMobileModalOpen(false)}
      />
    </div>
  );
}

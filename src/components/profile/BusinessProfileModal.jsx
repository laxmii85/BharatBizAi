import { useEffect, useId, useState } from 'react';
import { Building2, Check, X } from 'lucide-react';
import { Button, Input } from '../common';
import { profileService } from '../../services/profileService';
import { useAuthStore } from '../../store/useAuthStore';
import { useProfileStore } from '../../store/useProfileStore';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_SIZES,
  BUSINESS_TYPES,
  INDIA_COUNTRY_CODE,
  SUPPORTED_LANGUAGES,
} from '../../utils/constants';
import {
  sanitizeGstin,
  sanitizeIndianMobile,
  sanitizePinCode,
  validateGstinFormat,
  validateIndianMobile,
  validatePinCode,
} from '../../utils/validation';
import { cn } from '../../utils/cn';

function getInitialFormState(existingProfile, user, currentLanguage) {
  const registeredDigits = user?.mobileDigits || '';
  if (existingProfile) {
    return {
      ...existingProfile,
      businessContact: existingProfile.sameAsRegisteredMobile
        ? registeredDigits
        : existingProfile.businessContact || '',
    };
  }
  return {
    businessName: '',
    category: '',
    customCategory: '',
    businessType: '',
    businessSize: '',
    address: '',
    city: '',
    state: '',
    pinCode: '',
    gstin: '',
    noGstin: false,
    businessContact: '',
    sameAsRegisteredMobile: false,
    preferredLanguage: currentLanguage || 'en',
    yearsInBusiness: '',
    description: '',
  };
}

/**
 * Responsive Business Profile Completion form:
 * Full-screen sheet on mobile, centered modal on desktop.
 */
export function BusinessProfileModal() {
  const { t, language, setLanguage } = useTranslation();
  const { showToast } = useToast();

  const user = useAuthStore((state) => state.user);
  const businessProfile = useProfileStore((state) => state.businessProfile);
  const isBusinessProfileComplete = useProfileStore(
    (state) => state.isBusinessProfileComplete
  );
  const isOpen = useProfileStore((state) => state.isBusinessProfileOpen);
  const closeBusinessProfile = useProfileStore(
    (state) => state.closeBusinessProfile
  );
  const saveBusinessProfile = useProfileStore(
    (state) => state.saveBusinessProfile
  );

  const [form, setForm] = useState(() =>
    getInitialFormState(businessProfile, user, language)
  );
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const categoryId = useId();
  const descriptionId = useId();
  const noGstinId = useId();
  const sameMobileId = useId();
  const contactId = useId();

  useEffect(() => {
    if (isOpen) {
      setForm(getInitialFormState(businessProfile, user, language));
      setErrors({});
    }
  }, [isOpen, businessProfile, user, language]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeBusinessProfile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeBusinessProfile]);

  if (!isOpen) return null;

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleNoGstinToggle = (checked) => {
    setForm((prev) => ({
      ...prev,
      noGstin: checked,
      gstin: checked ? '' : prev.gstin,
    }));
    if (errors.gstin) {
      setErrors((prev) => ({ ...prev, gstin: undefined }));
    }
  };

  const handleSameMobileToggle = (checked) => {
    const registeredDigits = user?.mobileDigits || '';
    setForm((prev) => ({
      ...prev,
      sameAsRegisteredMobile: checked,
      businessContact: checked ? registeredDigits : prev.businessContact,
    }));
    if (errors.businessContact) {
      setErrors((prev) => ({ ...prev, businessContact: undefined }));
    }
  };

  const validateForm = () => {
    const nextErrors = {};

    const trimmedName = form.businessName.trim();
    if (!trimmedName) {
      nextErrors.businessName = t('businessProfile.errors.businessNameRequired');
    } else if (trimmedName.length < 2) {
      nextErrors.businessName = t('businessProfile.errors.businessNameTooShort');
    }

    if (!form.category) {
      nextErrors.category = t('businessProfile.errors.categoryRequired');
    }

    if (form.category === 'other' && !form.customCategory.trim()) {
      nextErrors.customCategory = t(
        'businessProfile.errors.customCategoryRequired'
      );
    }

    if (!form.businessType) {
      nextErrors.businessType = t('businessProfile.errors.businessTypeRequired');
    }

    if (!form.preferredLanguage) {
      nextErrors.preferredLanguage = t(
        'businessProfile.errors.preferredLanguageRequired'
      );
    }

    const pinCheck = validatePinCode(form.pinCode);
    if (!pinCheck.valid) {
      nextErrors.pinCode = t(pinCheck.errorKey);
    }

    if (!form.noGstin && form.gstin.trim()) {
      const gstCheck = validateGstinFormat(form.gstin);
      if (!gstCheck.valid) {
        nextErrors.gstin = t(gstCheck.errorKey);
      }
    }

    if (!form.sameAsRegisteredMobile && form.businessContact.trim()) {
      const mobileCheck = validateIndianMobile(form.businessContact);
      if (!mobileCheck.valid) {
        nextErrors.businessContact = t(mobileCheck.errorKey);
      }
    }

    if (form.yearsInBusiness !== '' && form.yearsInBusiness !== null) {
      const yearsNum = Number(form.yearsInBusiness);
      if (!Number.isInteger(yearsNum) || yearsNum < 0 || yearsNum > 150) {
        nextErrors.yearsInBusiness = t('businessProfile.errors.yearsInvalid');
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validateForm()) return;

    const payload = {
      ...form,
      businessName: form.businessName.trim(),
      customCategory:
        form.category === 'other' ? form.customCategory.trim() : '',
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pinCode: sanitizePinCode(form.pinCode),
      gstin: form.noGstin ? '' : sanitizeGstin(form.gstin),
      businessContact: form.sameAsRegisteredMobile
        ? user?.mobileDigits || ''
        : sanitizeIndianMobile(form.businessContact),
      description: form.description.trim(),
    };

    setIsSaving(true);
    try {
      const saved = await profileService.saveBusinessProfile(payload);
      saveBusinessProfile(saved);
      if (saved.preferredLanguage) {
        setLanguage(saved.preferredLanguage);
      }
      showToast({
        type: 'success',
        title: t('businessProfile.savedToastTitle'),
        message: t('businessProfile.savedToastDesc'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-warm-white sm:items-center sm:justify-center sm:bg-text-primary/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-profile-modal-title"
    >
      <div className="flex h-full w-full flex-col bg-surface sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-border-light sm:shadow-xl">
        {/* Sticky Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border-light px-4 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="business-profile-modal-title"
                className="text-xl font-bold text-text-primary"
              >
                {isBusinessProfileComplete
                  ? t('businessProfile.editModalTitle')
                  : t('businessProfile.modalTitle')}
              </h2>
              <p className="mt-0.5 text-sm text-text-secondary">
                {t('businessProfile.modalSubtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeBusinessProfile}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border-light px-3 py-2 text-sm font-semibold text-text-primary hover:bg-warm-white cursor-pointer"
            aria-label={t('common.close')}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('common.close')}</span>
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
          noValidate
        >
          <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
            {/* Section 1: Basic Business Details */}
            <fieldset className="space-y-4">
              <legend className="text-base font-bold text-deep-teal">
                {t('businessProfile.sections.basic')}
              </legend>

              <Input
                label={`${t('businessProfile.fields.businessName')} *`}
                placeholder={t('businessProfile.fields.businessNamePlaceholder')}
                value={form.businessName}
                onChange={(e) => updateField('businessName', e.target.value)}
                error={errors.businessName}
              />

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={categoryId}
                  className="text-sm font-semibold text-text-primary"
                >
                  {t('businessProfile.fields.category')} *
                </label>
                <select
                  id={categoryId}
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  aria-invalid={Boolean(errors.category)}
                  className={cn(
                    'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-text-primary transition-colors',
                    errors.category
                      ? 'border-error focus-visible:outline-error'
                      : 'border-border-light hover:border-text-secondary/50'
                  )}
                >
                  <option value="">
                    {t('businessProfile.fields.categoryPlaceholder')}
                  </option>
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t(`businessProfile.categories.${cat}`)}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="text-sm font-medium text-error" role="alert">
                    {errors.category}
                  </p>
                )}
              </div>

              {form.category === 'other' && (
                <Input
                  label={`${t('businessProfile.fields.customCategory')} *`}
                  placeholder={t(
                    'businessProfile.fields.customCategoryPlaceholder'
                  )}
                  value={form.customCategory}
                  onChange={(e) => updateField('customCategory', e.target.value)}
                  error={errors.customCategory}
                />
              )}

              {/* Primary Business Type */}
              <div className="space-y-2">
                <p className="text-sm font-semibold text-text-primary">
                  {t('businessProfile.fields.businessType')} *
                </p>
                <div
                  role="radiogroup"
                  aria-label={t('businessProfile.fields.businessType')}
                  className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                >
                  {BUSINESS_TYPES.map((typeKey) => {
                    const selected = form.businessType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => updateField('businessType', typeKey)}
                        className={cn(
                          'flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-center text-sm font-semibold transition-colors cursor-pointer',
                          selected
                            ? 'border-primary bg-soft-mint text-deep-teal'
                            : 'border-border-light bg-surface text-text-primary hover:bg-warm-white'
                        )}
                      >
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        )}
                        <span>{t(`businessProfile.types.${typeKey}`)}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.businessType && (
                  <p className="text-sm font-medium text-error" role="alert">
                    {errors.businessType}
                  </p>
                )}
              </div>

              {/* Business Size (Optional) */}
              <div className="space-y-2">
                <p className="text-sm font-semibold text-text-primary">
                  {t('businessProfile.fields.businessSize')}
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {BUSINESS_SIZES.map((sizeKey) => {
                    const selected = form.businessSize === sizeKey;
                    return (
                      <button
                        key={sizeKey}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          updateField('businessSize', selected ? '' : sizeKey)
                        }
                        className={cn(
                          'min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer',
                          selected
                            ? 'border-primary bg-soft-mint text-deep-teal'
                            : 'border-border-light bg-surface text-text-primary hover:bg-warm-white'
                        )}
                      >
                        {t(`businessProfile.sizes.${sizeKey}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            {/* Section 2: Location & Tax (Optional) */}
            <fieldset className="space-y-4 border-t border-border-light pt-5">
              <legend className="text-base font-bold text-deep-teal">
                {t('businessProfile.sections.locationTax')}
              </legend>

              <Input
                label={t('businessProfile.fields.address')}
                placeholder={t('businessProfile.fields.addressPlaceholder')}
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label={t('businessProfile.fields.city')}
                  placeholder={t('businessProfile.fields.cityPlaceholder')}
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                />

                <Input
                  label={t('businessProfile.fields.state')}
                  placeholder={t('businessProfile.fields.statePlaceholder')}
                  value={form.state}
                  onChange={(e) => updateField('state', e.target.value)}
                />

                <Input
                  label={t('businessProfile.fields.pinCode')}
                  placeholder={t('businessProfile.fields.pinCodePlaceholder')}
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pinCode}
                  onChange={(e) =>
                    updateField('pinCode', sanitizePinCode(e.target.value))
                  }
                  error={errors.pinCode}
                />
              </div>

              <div className="space-y-2.5">
                <Input
                  label={t('businessProfile.fields.gstin')}
                  placeholder={t('businessProfile.fields.gstinPlaceholder')}
                  maxLength={15}
                  disabled={form.noGstin}
                  value={form.noGstin ? '' : form.gstin}
                  onChange={(e) =>
                    updateField('gstin', sanitizeGstin(e.target.value))
                  }
                  error={form.noGstin ? undefined : errors.gstin}
                  hint={
                    form.noGstin ? undefined : t('businessProfile.fields.gstinNote')
                  }
                />

                <label
                  htmlFor={noGstinId}
                  className="inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-text-primary cursor-pointer"
                >
                  <input
                    id={noGstinId}
                    type="checkbox"
                    checked={form.noGstin}
                    onChange={(e) => handleNoGstinToggle(e.target.checked)}
                    className="h-5 w-5 rounded border-border-light accent-primary cursor-pointer"
                  />
                  <span>{t('businessProfile.fields.noGstin')}</span>
                </label>
              </div>
            </fieldset>

            {/* Section 3: Contact & Preferences */}
            <fieldset className="space-y-4 border-t border-border-light pt-5">
              <legend className="text-base font-bold text-deep-teal">
                {t('businessProfile.sections.contactPrefs')}
              </legend>

              <div className="space-y-2.5">
                <label
                  htmlFor={contactId}
                  className="block text-sm font-semibold text-text-primary"
                >
                  {t('businessProfile.fields.businessContact')}
                </label>

                <div className="flex items-stretch gap-2">
                  <div
                    className="flex min-h-12 shrink-0 items-center rounded-xl border border-border-light bg-warm-white px-3.5 text-base font-semibold text-deep-teal"
                    aria-hidden="true"
                  >
                    {INDIA_COUNTRY_CODE}
                  </div>
                  <input
                    id={contactId}
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    disabled={form.sameAsRegisteredMobile}
                    value={form.businessContact}
                    onChange={(e) =>
                      updateField(
                        'businessContact',
                        sanitizeIndianMobile(e.target.value)
                      )
                    }
                    placeholder={t(
                      'businessProfile.fields.businessContactPlaceholder'
                    )}
                    className={cn(
                      'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-text-primary placeholder:text-text-secondary/80 transition-colors',
                      errors.businessContact
                        ? 'border-error focus-visible:outline-error'
                        : 'border-border-light hover:border-text-secondary/50',
                      'disabled:bg-warm-white disabled:text-text-secondary disabled:cursor-not-allowed'
                    )}
                  />
                </div>
                {errors.businessContact && (
                  <p className="text-sm font-medium text-error" role="alert">
                    {errors.businessContact}
                  </p>
                )}

                <label
                  htmlFor={sameMobileId}
                  className="inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-text-primary cursor-pointer"
                >
                  <input
                    id={sameMobileId}
                    type="checkbox"
                    checked={form.sameAsRegisteredMobile}
                    onChange={(e) => handleSameMobileToggle(e.target.checked)}
                    className="h-5 w-5 rounded border-border-light accent-primary cursor-pointer"
                  />
                  <span>
                    {t('businessProfile.fields.sameAsRegisteredMobile')}
                  </span>
                </label>
              </div>

              {/* Preferred Language (Required) */}
              <div className="space-y-2">
                <p className="text-sm font-semibold text-text-primary">
                  {t('businessProfile.fields.preferredLanguage')} *
                </p>
                <div
                  role="radiogroup"
                  aria-label={t('businessProfile.fields.preferredLanguage')}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const selected = form.preferredLanguage === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() =>
                          updateField('preferredLanguage', lang.code)
                        }
                        className={cn(
                          'flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer',
                          selected
                            ? 'border-primary bg-soft-mint text-deep-teal'
                            : 'border-border-light bg-surface text-text-primary hover:bg-warm-white'
                        )}
                      >
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        )}
                        <span>{t(`businessProfile.languages.${lang.code}`)}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.preferredLanguage && (
                  <p className="text-sm font-medium text-error" role="alert">
                    {errors.preferredLanguage}
                  </p>
                )}
              </div>

              <Input
                label={t('businessProfile.fields.yearsInBusiness')}
                placeholder={t('businessProfile.fields.yearsPlaceholder')}
                type="number"
                inputMode="numeric"
                min="0"
                max="150"
                value={form.yearsInBusiness}
                onChange={(e) => updateField('yearsInBusiness', e.target.value)}
                error={errors.yearsInBusiness}
              />

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={descriptionId}
                  className="text-sm font-semibold text-text-primary"
                >
                  {t('businessProfile.fields.description')}
                </label>
                <textarea
                  id={descriptionId}
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder={t(
                    'businessProfile.fields.descriptionPlaceholder'
                  )}
                  className="w-full rounded-xl border border-border-light bg-surface px-4 py-3 text-base text-text-primary placeholder:text-text-secondary/80 hover:border-text-secondary/50"
                />
              </div>
            </fieldset>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-col-reverse gap-2.5 border-t border-border-light bg-surface px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={closeBusinessProfile}
            >
              {t('businessProfile.skipButton')}
            </Button>
            <Button type="submit" size="lg" loading={isSaving}>
              {isSaving
                ? t('businessProfile.savingButton')
                : t('businessProfile.saveButton')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

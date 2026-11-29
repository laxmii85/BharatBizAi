import { useEffect, useId, useState } from 'react';
import { AlertCircle, Smartphone, User } from 'lucide-react';
import { Button, Input, Modal } from '../common';
import { khataService } from '../../services/khataService';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';
import { INDIA_COUNTRY_CODE } from '../../utils/constants';
import {
  sanitizeIndianMobile,
  validateFullName,
  validateIndianMobile,
} from '../../utils/validation';
import { cn } from '../../utils/cn';

/**
 * Modal form to add a new Customer or Supplier.
 */
export function AddPartyModal({ isOpen, partyType, onClose, onCreated }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const mobileId = useId();
  const notesId = useId();

  const isSupplier = partyType === 'supplier';

  const [name, setName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setPhoneDigits('');
      setNotes('');
      setErrors({});
      setSubmitError('');
      setIsSaving(false);
    }
  }, [isOpen, partyType]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nameCheck = validateFullName(name);
    const mobileCheck = validateIndianMobile(phoneDigits);

    if (!nameCheck.valid || !mobileCheck.valid) {
      setErrors({
        name: nameCheck.valid ? undefined : t(nameCheck.errorKey),
        phone: mobileCheck.valid ? undefined : t(mobileCheck.errorKey),
      });
      return;
    }

    setIsSaving(true);
    setSubmitError('');
    try {
      const created = await khataService.createParty({
        party_type: isSupplier ? 'supplier' : 'customer',
        name: nameCheck.value,
        phone: mobileCheck.digits,
        notes: notes.trim(),
      });

      showToast({
        type: 'success',
        title: isSupplier
          ? t('khata.addSupplier')
          : t('khata.addCustomer'),
        message: t('khata.addModal.createdToast'),
      });
      onCreated?.(created);
      onClose();
    } catch {
      setSubmitError(t('khata.addModal.saveError'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isSupplier
          ? t('khata.addModal.supplierTitle')
          : t('khata.addModal.customerTitle')
      }
      description={
        isSupplier
          ? t('khata.addModal.supplierSubtitle')
          : t('khata.addModal.customerSubtitle')
      }
      closeLabel={t('common.close')}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label={`${t('khata.addModal.nameLabel')} *`}
          placeholder={
            isSupplier
              ? t('khata.addModal.supplierNamePlaceholder')
              : t('khata.addModal.customerNamePlaceholder')
          }
          leftIcon={User}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
        />

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={mobileId}
            className="text-sm font-semibold text-text-primary"
          >
            {t('khata.addModal.mobileLabel')} *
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
              value={phoneDigits}
              onChange={(e) => {
                setPhoneDigits(sanitizeIndianMobile(e.target.value));
                if (errors.phone) {
                  setErrors((prev) => ({ ...prev, phone: undefined }));
                }
              }}
              placeholder={t('khata.addModal.mobilePlaceholder')}
              className={cn(
                'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-text-primary',
                errors.phone ? 'border-error' : 'border-border-light'
              )}
            />
          </div>
          {errors.phone && (
            <p className="text-sm font-medium text-error" role="alert">
              {errors.phone}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={notesId}
            className="text-sm font-semibold text-text-primary"
          >
            {t('khata.addModal.notesLabel')}
          </label>
          <textarea
            id={notesId}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('khata.addModal.notesPlaceholder')}
            className="w-full rounded-xl border border-border-light bg-surface px-4 py-2.5 text-base text-text-primary placeholder:text-text-secondary/80"
          />
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-error/30 bg-red-50 px-3 py-2.5 text-sm font-medium text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={isSaving}>
            {isSaving
              ? t('khata.addModal.saving')
              : isSupplier
                ? t('khata.addModal.saveSupplier')
                : t('khata.addModal.saveCustomer')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

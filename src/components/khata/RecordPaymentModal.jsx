import { useEffect, useId, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { Button, Input, Modal } from '../common';
import { khataService } from '../../services/khataService';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

const PAYMENT_MODES = ['cash', 'upi', 'bank'];

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Simple Record Payment modal supporting partial payments.
 */
export function RecordPaymentModal({
  isOpen,
  parties = [],
  defaultParty = null,
  defaultTransactionId = null,
  onClose,
  onSuccess,
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const partySelectId = useId();
  const modeId = useId();

  const [selectedPartyId, setSelectedPartyId] = useState(defaultParty?.id || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [paymentMode, setPaymentMode] = useState('cash');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedPartyId(defaultParty?.id || parties[0]?.id || '');
      setAmount('');
      setDate(getTodayIsoDate());
      setPaymentMode('cash');
      setDescription('');
      setErrors({});
      setSubmitError('');
      setIsSaving(false);
    }
  }, [isOpen, defaultParty, parties]);

  const activeParty =
    defaultParty || parties.find((p) => p.id === selectedPartyId) || null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};

    if (!selectedPartyId) {
      nextErrors.party = t('khata.paymentModal.errors.partyRequired');
    }
    const numericAmount = Number(amount);
    if (!amount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = t('khata.paymentModal.errors.amountInvalid');
    }
    if (!date) {
      nextErrors.date = t('khata.paymentModal.errors.dateRequired');
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    setSubmitError('');
    try {
      const targetTxnId =
        defaultTransactionId ||
        activeParty?.primary_transaction_id ||
        selectedPartyId;

      const result = await khataService.recordPayment({
        transactionId: targetTxnId,
        partyId: selectedPartyId,
        amount: numericAmount,
        date,
        paymentMode,
        description: description.trim(),
      });

      showToast({
        type: 'success',
        title: t('khata.paymentModal.title'),
        message: t('khata.paymentModal.successToast'),
      });
      onSuccess?.(result);
      onClose();
    } catch {
      setSubmitError(t('khata.paymentModal.saveError'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('khata.paymentModal.title')}
      description={t('khata.paymentModal.subtitle')}
      closeLabel={t('common.close')}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {defaultParty ? (
          <div className="flex items-center justify-between rounded-xl border border-border-light bg-warm-white px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-text-secondary">
                {t('khata.paymentModal.partyLabel')}
              </p>
              <p className="text-base font-bold text-text-primary">
                {defaultParty.name}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-text-secondary">
                {t('khata.outstandingBalance')}
              </p>
              <p className="text-base font-bold text-deep-teal">
                ₹{Number(defaultParty.outstanding_balance || 0).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={partySelectId}
              className="text-sm font-semibold text-text-primary"
            >
              {t('khata.paymentModal.partyLabel')} *
            </label>
            <select
              id={partySelectId}
              value={selectedPartyId}
              onChange={(e) => {
                setSelectedPartyId(e.target.value);
                if (errors.party) {
                  setErrors((prev) => ({ ...prev, party: undefined }));
                }
              }}
              className={cn(
                'min-h-12 w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-text-primary',
                errors.party ? 'border-error' : 'border-border-light'
              )}
            >
              <option value="">{t('khata.paymentModal.selectParty')}</option>
              {parties.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.name} (₹
                  {Number(party.outstanding_balance || 0).toLocaleString('en-IN')})
                </option>
              ))}
            </select>
            {errors.party && (
              <p className="text-sm font-medium text-error" role="alert">
                {errors.party}
              </p>
            )}
          </div>
        )}

        <Input
          label={`${t('khata.paymentModal.amountLabel')} *`}
          type="number"
          inputMode="decimal"
          min="1"
          placeholder={t('khata.paymentModal.amountPlaceholder')}
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            if (errors.amount) {
              setErrors((prev) => ({ ...prev, amount: undefined }));
            }
          }}
          error={errors.amount}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={`${t('khata.paymentModal.dateLabel')} *`}
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (errors.date) {
                setErrors((prev) => ({ ...prev, date: undefined }));
              }
            }}
            error={errors.date}
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={modeId}
              className="text-sm font-semibold text-text-primary"
            >
              {t('khata.paymentModal.modeLabel')}
            </label>
            <select
              id={modeId}
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-border-light bg-surface px-4 py-2.5 text-base text-text-primary"
            >
              {PAYMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {t(`transactionDraft.paymentModes.${mode}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          label={t('khata.paymentModal.descriptionLabel')}
          placeholder={t('khata.paymentModal.descriptionPlaceholder')}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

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
          <Button type="submit" leftIcon={Check} loading={isSaving}>
            {isSaving
              ? t('khata.paymentModal.savingButton')
              : t('khata.paymentModal.confirmButton')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

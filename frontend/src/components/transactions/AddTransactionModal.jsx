import { useEffect, useId, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { Button, Input, Modal } from '../common';
import { transactionsService } from '../../services/transactionsService';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';
import { cn } from '../../utils/cn';

const MANUAL_TRANSACTION_TYPES = [
  'sale',
  'credit_sale',
  'expense',
  'purchase',
  'customer_payment',
  'supplier_payment',
];

const PAYMENT_MODES = ['cash', 'upi', 'bank', 'credit'];

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Simple manual transaction entry modal supporting Sale, Credit sale,
 * Expense, Purchase, Customer payment, and Supplier payment.
 */
export function AddTransactionModal({ isOpen, onClose, onCreated }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const typeId = useId();
  const modeId = useId();

  const [transactionType, setTransactionType] = useState('sale');
  const [party, setParty] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [paymentMode, setPaymentMode] = useState('cash');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTransactionType('sale');
      setParty('');
      setAmount('');
      setDate(getTodayIsoDate());
      setPaymentMode('cash');
      setDescription('');
      setErrors({});
      setSubmitError('');
      setIsSaving(false);
    }
  }, [isOpen]);

  const handleTypeChange = (nextType) => {
    setTransactionType(nextType);
    if (nextType === 'credit_sale') {
      setPaymentMode('credit');
    } else if (paymentMode === 'credit') {
      setPaymentMode('cash');
    }
    if (errors.party) {
      setErrors((prev) => ({ ...prev, party: undefined }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};

    const requiresParty = [
      'credit_sale',
      'customer_payment',
      'supplier_payment',
    ].includes(transactionType);

    if (requiresParty && !party.trim()) {
      nextErrors.party = t('transactions.addModal.errors.partyRequired');
    }

    const numericAmount = Number(amount);
    if (!amount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = t('transactions.addModal.errors.amountInvalid');
    }

    if (!date) {
      nextErrors.date = t('transactions.addModal.errors.dateRequired');
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    setSubmitError('');
    try {
      const created = await transactionsService.createTransaction({
        transaction_type: transactionType,
        party: party.trim(),
        amount: numericAmount,
        date,
        payment_mode: paymentMode,
        description: description.trim(),
      });

      showToast({
        type: 'success',
        title: t('transactions.addButton'),
        message: t('transactions.addModal.createdToast'),
      });
      onCreated?.(created);
      onClose();
    } catch {
      setSubmitError(t('transactions.addModal.saveError'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('transactions.addModal.title')}
      description={t('transactions.addModal.subtitle')}
      closeLabel={t('common.close')}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={typeId}
            className="text-sm font-semibold text-text-primary"
          >
            {t('transactions.fields.type')} *
          </label>
          <select
            id={typeId}
            value={transactionType}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="min-h-12 w-full rounded-xl border border-border-light bg-surface px-4 py-2.5 text-base text-text-primary"
          >
            {MANUAL_TRANSACTION_TYPES.map((typeKey) => (
              <option key={typeKey} value={typeKey}>
                {t(`transactions.types.${typeKey}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={`${t('transactions.fields.amount')} *`}
            type="number"
            inputMode="decimal"
            min="1"
            placeholder={t('transactions.addModal.amountPlaceholder')}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (errors.amount) {
                setErrors((prev) => ({ ...prev, amount: undefined }));
              }
            }}
            error={errors.amount}
          />

          <Input
            label={`${t('transactions.fields.date')} *`}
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
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('transactions.fields.party')}
            placeholder={t('transactions.addModal.partyPlaceholder')}
            value={party}
            onChange={(e) => {
              setParty(e.target.value);
              if (errors.party) {
                setErrors((prev) => ({ ...prev, party: undefined }));
              }
            }}
            error={errors.party}
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={modeId}
              className="text-sm font-semibold text-text-primary"
            >
              {t('transactions.fields.paymentMode')}
            </label>
            <select
              id={modeId}
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className={cn(
                'min-h-12 w-full rounded-xl border border-border-light bg-surface px-4 py-2.5 text-base text-text-primary'
              )}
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
          label={t('transactions.fields.description')}
          placeholder={t('transactions.addModal.descriptionPlaceholder')}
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
              ? t('transactions.addModal.saving')
              : t('transactions.addModal.saveButton')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

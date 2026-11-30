import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Smartphone,
  X,
} from 'lucide-react';
import { Button, Input } from '../common';
import { useTranslation } from '../../i18n/useTranslation';
import { ROUTES } from '../../utils/constants';
import { cn } from '../../utils/cn';

const TRANSACTION_TYPE_OPTIONS = [
  'sale',
  'cash_sale',
  'credit_given',
  'credit_sale',
  'cash_purchase',
  'credit_purchase',
  'expense',
  'payment_received',
  'customer_payment',
  'payment_made',
  'supplier_payment',
  'sales_return',
  'purchase_return',
];

const TYPE_LABELS_FALLBACK = {
  cash_sale: 'Cash Sale',
  credit_sale: 'Credit Sale (Udhaar)',
  cash_purchase: 'Cash Purchase',
  credit_purchase: 'Credit Purchase',
  customer_payment: 'Customer Payment',
  supplier_payment: 'Supplier Payment',
  sales_return: 'Sales Return',
  purchase_return: 'Purchase Return',
};

const PAYMENT_MODE_OPTIONS = ['cash', 'upi', 'bank', 'credit'];

function getPartyName(draft) {
  return (draft.party || draft.party_name || '').trim();
}

function getDraftDate(draft) {
  return draft.date || draft.transaction_date || new Date().toISOString().slice(0, 10);
}

function getMissingValidationKeys(draft) {
  const missing = [];
  if (!draft.transaction_type) missing.push('transaction_type');
  if (
    !getPartyName(draft) &&
    ['credit_sale', 'credit_given', 'customer_payment', 'payment_received', 'credit_purchase', 'supplier_payment', 'payment_made'].includes(draft.transaction_type)
  ) {
    missing.push('party');
  }
  const numericAmount = Number(draft.amount);
  if (!draft.amount || Number.isNaN(numericAmount) || numericAmount <= 0) {
    missing.push('amount');
  }
  if (!getDraftDate(draft)) missing.push('date');
  return missing;
}

/**
 * Interactive transaction draft preview, inline editor, clarification prompt,
 * explicit Confirm & Save, Cancel, and Guest restriction CTA.
 */
export function TransactionDraftCard({
  draft,
  isGuest,
  isDuplicateSubmitted,
  onUpdateDraft,
  onConfirmSave,
  onCancelDraft,
}) {
  const { t } = useTranslation();
  const typeSelectId = useId();
  const paymentModeId = useId();

  const initialMissing = getMissingValidationKeys(draft);
  const [isEditing, setIsEditing] = useState(initialMissing.length > 0);
  const [isSaving, setIsSaving] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);

  const status = draft.uiStatus || 'draft'; // 'draft' | 'saved' | 'failed' | 'cancelled'
  const isSaved = status === 'saved';
  const isCancelled = status === 'cancelled';
  const isFailed = status === 'failed';
  const isReadOnly = isSaved || isCancelled;

  const missingKeys = getMissingValidationKeys(draft);
  const needsClarification = !isReadOnly && missingKeys.length > 0;

  const handleFieldChange = (field, value) => {
    onUpdateDraft({
      [field]: value,
      uiStatus: isFailed ? 'draft' : status,
      errorMessage: '',
    });
  };

  const handleConfirmClick = async () => {
    if (isReadOnly || isSaving) return;

    if (isGuest) {
      setShowGuestPrompt(true);
      return;
    }

    if (isDuplicateSubmitted) {
      onUpdateDraft({
        uiStatus: 'failed',
        errorMessage: t('transactionDraft.duplicateErrorMessage'),
      });
      return;
    }

    if (missingKeys.length > 0) {
      setIsEditing(true);
      return;
    }

    setIsSaving(true);
    try {
      await onConfirmSave(draft);
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelClick = () => {
    if (isReadOnly || isSaving) return;
    setIsEditing(false);
    setShowGuestPrompt(false);
    onCancelDraft(draft.draft_id);
  };

  const formattedAmount =
    draft.amount && !Number.isNaN(Number(draft.amount))
      ? `₹${Number(draft.amount).toLocaleString('en-IN')}`
      : '—';

  return (
    <div
      className={cn(
        'mt-3 rounded-2xl border p-4 transition-colors',
        isSaved && 'border-success/35 bg-soft-mint/45',
        isCancelled && 'border-border-light bg-warm-white opacity-85',
        isFailed && 'border-error/35 bg-red-50/40',
        !isSaved && !isCancelled && !isFailed && 'border-primary/30 bg-warm-white'
      )}
    >
      {/* Accessible Status Badge Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {isSaved ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-mint px-3 py-1 text-xs font-bold text-success">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('transactionDraft.statuses.saved')}
          </span>
        ) : isCancelled ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-text-secondary">
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            {t('transactionDraft.statuses.cancelled')}
          </span>
        ) : isFailed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-error">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {t('transactionDraft.statuses.failed')}
          </span>
        ) : needsClarification ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-amber-50 px-3 py-1 text-xs font-bold text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {t('transactionDraft.statuses.needs_clarification')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ai-accent px-3 py-1 text-xs font-bold text-deep-teal">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {t('transactionDraft.statuses.draft')}
          </span>
        )}

        {!isReadOnly && (
          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border-light bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-soft-mint/50 cursor-pointer"
          >
            {isEditing ? (
              <>
                <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{t('transactionDraft.actions.doneEditing')}</span>
              </>
            ) : (
              <>
                <Edit3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{t('transactionDraft.actions.edit')}</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Friendly Clarification Banner for Missing Essential Fields */}
      {needsClarification && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-warning/30 bg-amber-50 px-3.5 py-2.5 text-sm text-text-primary"
        >
          <p className="font-semibold text-warning">
            {t('transactionDraft.clarificationBanner')}
          </p>
          <ul className="mt-1 list-disc pl-5 text-xs text-text-secondary">
            {missingKeys.map((key) => (
              <li key={key}>{t(`transactionDraft.missing.${key}`)}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Unknown Party Advisory */}
      {!isReadOnly && draft.is_unknown_party && (draft.party || '').trim() && (
        <p className="mb-3 rounded-xl border border-border-light bg-surface px-3 py-2 text-xs font-medium text-text-secondary">
          {t('transactionDraft.unknownPartyNote')}
        </p>
      )}

      {/* API / Duplicate Error Alert */}
      {isFailed && draft.errorMessage && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-xl border border-error/30 bg-red-50 px-3 py-2.5 text-sm font-medium text-error"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{draft.errorMessage}</span>
        </div>
      )}

      {/* Preview Mode vs Inline Edit Mode */}
      {!isEditing || isReadOnly ? (
        <dl className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl bg-surface p-3 border border-border-light">
            <dt className="text-xs font-semibold text-text-secondary">
              {t('transactionDraft.fields.transactionType')}
            </dt>
            <dd className="mt-0.5 text-sm font-bold text-text-primary">
              {draft.transaction_type
                ? TYPE_LABELS_FALLBACK[draft.transaction_type] ||
                  t(`transactionDraft.types.${draft.transaction_type}`)
                : '—'}
            </dd>
          </div>

          <div className="rounded-xl bg-surface p-3 border border-border-light">
            <dt className="text-xs font-semibold text-text-secondary">
              {t('transactionDraft.fields.amount')}
            </dt>
            <dd className="mt-0.5 text-lg font-bold text-deep-teal">
              {formattedAmount}
            </dd>
          </div>

          <div className="rounded-xl bg-surface p-3 border border-border-light">
            <dt className="text-xs font-semibold text-text-secondary">
              {t('transactionDraft.fields.party')}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-text-primary">
              {getPartyName(draft) || '—'}
              {draft.existing_balance !== null && draft.existing_balance !== undefined && (
                <span className="ml-2 text-xs font-medium text-text-secondary">
                  (Balance: ₹{Number(draft.existing_balance).toLocaleString('en-IN')})
                </span>
              )}
            </dd>
          </div>

          <div className="rounded-xl bg-surface p-3 border border-border-light">
            <dt className="text-xs font-semibold text-text-secondary">
              {t('transactionDraft.fields.date')}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold text-text-primary">
              {getDraftDate(draft)}
            </dd>
          </div>

          {Array.isArray(draft.items) && draft.items.length > 0 && (
            <div className="rounded-xl bg-surface p-3 border border-border-light sm:col-span-2">
              <dt className="mb-1.5 text-xs font-semibold text-text-secondary">
                Items
              </dt>
              <dd className="space-y-1 text-xs text-text-primary">
                {draft.items.map((it, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {it.product_name} ({it.quantity} {it.unit || 'pcs'})
                    </span>
                    <span>
                      {it.unit_price ? `₹${it.unit_price} = ₹${it.line_total ?? (it.quantity * it.unit_price)}` : 'Price pending'}
                    </span>
                  </div>
                ))}
              </dd>
            </div>
          )}

          {draft.payment_mode && (
            <div className="rounded-xl bg-surface p-3 border border-border-light">
              <dt className="text-xs font-semibold text-text-secondary">
                {t('transactionDraft.fields.paymentMode')}
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-text-primary">
                {t(`transactionDraft.paymentModes.${draft.payment_mode}`)}
              </dd>
            </div>
          )}

          <div className="rounded-xl bg-surface p-3 border border-border-light sm:col-span-2">
            <dt className="text-xs font-semibold text-text-secondary">
              {t('transactionDraft.fields.description')}
            </dt>
            <dd className="mt-0.5 text-sm text-text-primary">
              {draft.description || '—'}
            </dd>
          </div>
        </dl>
      ) : (
        <div className="space-y-3 rounded-xl border border-border-light bg-surface p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={typeSelectId}
                className="text-sm font-semibold text-text-primary"
              >
                {t('transactionDraft.fields.transactionType')} *
              </label>
              <select
                id={typeSelectId}
                value={draft.transaction_type || ''}
                onChange={(e) =>
                  handleFieldChange('transaction_type', e.target.value)
                }
                className="min-h-12 w-full rounded-xl border border-border-light bg-surface px-3 py-2 text-base text-text-primary"
              >
                <option value="">{t('transactionDraft.selectType')}</option>
                {TRANSACTION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {TYPE_LABELS_FALLBACK[opt] || t(`transactionDraft.types.${opt}`)}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label={`${t('transactionDraft.fields.amount')} *`}
              type="number"
              inputMode="decimal"
              min="1"
              placeholder={t('transactionDraft.amountPlaceholder')}
              value={draft.amount ?? ''}
              onChange={(e) => handleFieldChange('amount', e.target.value)}
            />

            <Input
              label={`${t('transactionDraft.fields.party')} *`}
              placeholder={t('transactionDraft.partyPlaceholder')}
              value={getPartyName(draft)}
              onChange={(e) =>
                onUpdateDraft({
                  party: e.target.value,
                  party_name: e.target.value,
                  uiStatus: isFailed ? 'draft' : status,
                  errorMessage: '',
                })
              }
            />

            <Input
              label={`${t('transactionDraft.fields.date')} *`}
              type="date"
              value={getDraftDate(draft)}
              onChange={(e) =>
                onUpdateDraft({
                  date: e.target.value,
                  transaction_date: e.target.value,
                  uiStatus: isFailed ? 'draft' : status,
                  errorMessage: '',
                })
              }
            />

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={paymentModeId}
                className="text-sm font-semibold text-text-primary"
              >
                {t('transactionDraft.fields.paymentMode')}
              </label>
              <select
                id={paymentModeId}
                value={draft.payment_mode || ''}
                onChange={(e) =>
                  handleFieldChange('payment_mode', e.target.value)
                }
                className="min-h-12 w-full rounded-xl border border-border-light bg-surface px-3 py-2 text-base text-text-primary"
              >
                <option value="">
                  {t('transactionDraft.selectPaymentMode')}
                </option>
                {PAYMENT_MODE_OPTIONS.map((mode) => (
                  <option key={mode} value={mode}>
                    {t(`transactionDraft.paymentModes.${mode}`)}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label={t('transactionDraft.fields.description')}
              placeholder={t('transactionDraft.descriptionPlaceholder')}
              value={draft.description || ''}
              onChange={(e) => handleFieldChange('description', e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Original Transcript */}
      {draft.original_transcript && (
        <p className="mt-3 text-xs text-text-secondary">
          <span className="font-semibold">
            {t('transactionDraft.fields.transcript')}:
          </span>{' '}
          &ldquo;{draft.original_transcript}&rdquo;
        </p>
      )}

      {/* Guest Registration Prompt on Save Attempt */}
      {showGuestPrompt && isGuest && !isReadOnly && (
        <div className="mt-3 rounded-xl border border-primary/30 bg-soft-mint/70 p-3.5 space-y-2.5">
          <p className="text-sm font-bold text-deep-teal">
            {t('transactionDraft.guestSaveTitle')}
          </p>
          <p className="text-xs text-text-secondary">
            {t('transactionDraft.guestSaveDesc')}
          </p>
          <Link to={ROUTES.LOGIN} className="inline-block">
            <Button size="sm" leftIcon={Smartphone}>
              {t('transactionDraft.guestSaveCta')}
            </Button>
          </Link>
        </div>
      )}

      {/* Cancelled notice */}
      {isCancelled && (
        <p className="mt-3 text-xs font-medium text-text-secondary">
          {t('transactionDraft.cancelledMessage')}
        </p>
      )}

      {/* Primary Action Bar */}
      {!isReadOnly && (
        <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="md"
            leftIcon={X}
            onClick={handleCancelClick}
            disabled={isSaving}
          >
            {t('transactionDraft.actions.cancel')}
          </Button>
          <Button
            type="button"
            size="md"
            leftIcon={Check}
            loading={isSaving}
            onClick={handleConfirmClick}
          >
            {isSaving
              ? t('transactionDraft.actions.saving')
              : t('transactionDraft.actions.confirmSave')}
          </Button>
        </div>
      )}
    </div>
  );
}

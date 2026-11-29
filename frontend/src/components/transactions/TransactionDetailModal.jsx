import { Button, Modal } from '../common';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Clean read-only Transaction Detail View modal.
 */
export function TransactionDetailModal({ transaction, onClose }) {
  const { t } = useTranslation();

  if (!transaction) return null;

  const typeLabel = transaction.transaction_type
    ? t(`transactions.types.${transaction.transaction_type}`)
    : '—';

  const statusLabel = transaction.status
    ? t(`transactions.statuses.${transaction.status}`)
    : '—';

  const paymentLabel = transaction.payment_mode
    ? t(`transactionDraft.paymentModes.${transaction.payment_mode}`)
    : '—';

  return (
    <Modal
      isOpen={Boolean(transaction)}
      onClose={onClose}
      title={t('transactions.detailTitle')}
      closeLabel={t('common.close')}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-warm-white p-3">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.type')}
          </dt>
          <dd className="mt-0.5 text-sm font-bold text-text-primary">
            {typeLabel}
          </dd>
        </div>

        <div className="rounded-xl bg-warm-white p-3">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.amount')}
          </dt>
          <dd className="mt-0.5 text-lg font-bold text-deep-teal">
            ₹{Number(transaction.amount || 0).toLocaleString('en-IN')}
          </dd>
        </div>

        <div className="rounded-xl bg-warm-white p-3">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.party')}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold text-text-primary">
            {transaction.party || '—'}
          </dd>
        </div>

        <div className="rounded-xl bg-warm-white p-3">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.date')}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold text-text-primary">
            {transaction.date || '—'}
          </dd>
        </div>

        <div className="rounded-xl bg-warm-white p-3">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.paymentMode')}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold text-text-primary">
            {paymentLabel}
          </dd>
        </div>

        <div className="rounded-xl bg-warm-white p-3">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.status')}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold text-text-primary">
            {statusLabel}
          </dd>
        </div>

        <div className="rounded-xl bg-warm-white p-3 sm:col-span-2">
          <dt className="text-xs font-semibold text-text-secondary">
            {t('transactions.fields.description')}
          </dt>
          <dd className="mt-0.5 text-sm text-text-primary">
            {transaction.description || '—'}
          </dd>
        </div>
      </dl>
    </Modal>
  );
}

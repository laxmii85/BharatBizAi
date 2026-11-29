import { Printer } from 'lucide-react';
import { Button, Modal } from '../common';
import { useProfileStore } from '../../store/useProfileStore';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Clean printable Invoice Preview modal rendering backend-calculated totals.
 */
export function InvoicePreviewModal({ invoice, onClose }) {
  const { t } = useTranslation();
  const businessProfile = useProfileStore((state) => state.businessProfile);

  if (!invoice) return null;

  return (
    <Modal
      isOpen={Boolean(invoice)}
      onClose={onClose}
      title={t('invoices.previewModal.title')}
      closeLabel={t('common.close')}
      className="max-w-2xl"
      footer={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            leftIcon={Printer}
            onClick={() => window.print()}
          >
            {t('invoices.previewModal.printButton')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-warm-white p-4 border border-border-light">
          <div>
            <p className="text-lg font-bold text-deep-teal">
              {businessProfile?.businessName || t('brandName')}
            </p>
            {businessProfile?.city && (
              <p className="text-xs text-text-secondary">
                {[businessProfile.city, businessProfile.state]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-text-primary">
              {invoice.invoice_number}
            </p>
            <p className="text-xs text-text-secondary">{invoice.date}</p>
          </div>
        </div>

        <div className="rounded-xl border border-border-light p-3.5 text-sm">
          <p className="text-xs font-semibold text-text-secondary uppercase">
            {t('invoices.previewModal.billedTo')}
          </p>
          <p className="mt-0.5 font-bold text-text-primary">
            {invoice.customer_name}
          </p>
          {invoice.customer_phone && (
            <p className="text-xs text-text-secondary">
              +91 {invoice.customer_phone}
            </p>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-border-light">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border-light bg-warm-white text-xs font-semibold text-text-secondary">
                <th className="px-3 py-2">{t('invoices.createModal.itemName')}</th>
                <th className="px-3 py-2 text-right">{t('invoices.createModal.qty')}</th>
                <th className="px-3 py-2 text-right">{t('invoices.createModal.unitPrice')}</th>
                <th className="px-3 py-2 text-right">{t('invoices.createModal.taxRate')}</th>
                <th className="px-3 py-2 text-right">{t('invoices.previewModal.lineTotal')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light">
              {(invoice.items || []).map((item, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2 font-medium text-text-primary">
                    {item.name}
                  </td>
                  <td className="px-3 py-2 text-right">{item.quantity}</td>
                  <td className="px-3 py-2 text-right">
                    ₹{Number(item.unit_price || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {item.tax_rate ? `${item.tax_rate}%` : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">
                    ₹{Number(item.line_total || 0).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ml-auto max-w-xs space-y-1.5 rounded-xl bg-warm-white p-3.5 text-sm border border-border-light">
          <div className="flex justify-between">
            <span className="text-text-secondary">
              {t('invoices.createModal.subtotal')}
            </span>
            <span className="font-semibold">
              ₹{Number(invoice.subtotal || 0).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-text-secondary">
              {t('invoices.createModal.taxTotal')}
            </span>
            <span className="font-semibold">
              ₹{Number(invoice.tax_amount || 0).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between border-t border-border-light pt-1.5 text-base font-bold text-deep-teal">
            <span>{t('invoices.createModal.grandTotal')}</span>
            <span>₹{Number(invoice.total || 0).toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

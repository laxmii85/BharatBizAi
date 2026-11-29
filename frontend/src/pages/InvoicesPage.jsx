import { useCallback, useEffect, useState } from 'react';
import { Eye, FileText, Plus } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/common';
import {
  CreateInvoiceModal,
  InvoicePreviewModal,
} from '../components/invoices';
import { invoiceService } from '../services/invoiceService';
import { useTranslation } from '../i18n/useTranslation';
import { cn } from '../utils/cn';

/**
 * Invoice listing, creation, and preview page.
 */
export function InvoicesPage() {
  const { t } = useTranslation();

  const [invoices, setInvoices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);

  const loadInvoices = useCallback(async () => {
    setIsLoading(true);
    setError(false);
    try {
      const data = await invoiceService.listInvoices();
      setInvoices(Array.isArray(data?.items) ? data.items : []);
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const handleCreated = (createdInvoice) => {
    loadInvoices();
    if (createdInvoice) {
      setPreviewInvoice(createdInvoice);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary">
                {t('invoices.title')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('invoices.subtitle')}
              </p>
            </div>
          </div>

          <Button
            size="md"
            leftIcon={Plus}
            onClick={() => setIsCreateOpen(true)}
            className="shrink-0"
          >
            {t('invoices.createButton')}
          </Button>
        </div>
      </Card>

      <Card>
        {isLoading ? (
          <LoadingState message={t('common.loading')} />
        ) : error ? (
          <ErrorState
            title={t('invoices.loadError')}
            onRetry={loadInvoices}
            retryLabel={t('common.retry')}
          />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={t('invoices.emptyTitle')}
            description={t('invoices.emptyDesc')}
            action={
              <Button leftIcon={Plus} onClick={() => setIsCreateOpen(true)}>
                {t('invoices.createButton')}
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {invoices.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-col gap-3 rounded-2xl border border-border-light bg-warm-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-deep-teal">
                      {inv.invoice_number}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {inv.date}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                        inv.status === 'paid'
                          ? 'bg-soft-mint text-success'
                          : 'bg-surface text-text-secondary border border-border-light'
                      )}
                    >
                      {t(`invoices.statuses.${inv.status || 'issued'}`)}
                    </span>
                  </div>
                  <p className="truncate text-base font-semibold text-text-primary">
                    {inv.customer_name}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-text-secondary">
                      {t('invoices.total')}
                    </p>
                    <p className="text-lg font-bold text-text-primary">
                      ₹{Number(inv.total || 0).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={Eye}
                    onClick={() => setPreviewInvoice(inv)}
                  >
                    {t('invoices.previewAction')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CreateInvoiceModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleCreated}
      />

      <InvoicePreviewModal
        invoice={previewInvoice}
        onClose={() => setPreviewInvoice(null)}
      />
    </div>
  );
}

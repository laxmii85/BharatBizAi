import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  IndianRupee,
  Phone,
  Truck,
  Users,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/common';
import { RecordPaymentModal } from '../components/khata';
import { khataService } from '../services/khataService';
import { useTranslation } from '../i18n/useTranslation';
import { INDIA_COUNTRY_CODE, ROUTES } from '../utils/constants';
import { cn } from '../utils/cn';

/**
 * Customer or Supplier Detail & Ledger page.
 * Displays backend-supplied total outstanding, ledger entries, and Record Payment action.
 */
export function PartyDetailPage({ expectedType }) {
  const { id } = useParams();
  const { t } = useTranslation();

  const [party, setParty] = useState(null);
  const [entries, setEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);

  const loadLedger = useCallback(async () => {
    setIsLoading(true);
    setError(false);
    try {
      const data = await khataService.getPartyLedger(id);
      setParty(data.party);
      setEntries(data.entries || []);
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const isSupplier = (party?.party_type || expectedType) === 'supplier';
  const backRoute = isSupplier ? ROUTES.SUPPLIERS : ROUTES.CUSTOMERS;
  const backLabel = isSupplier
    ? t('khata.backToSuppliers')
    : t('khata.backToCustomers');
  const Icon = isSupplier ? Truck : Users;

  const hasRunningBalance = entries.some(
    (entry) =>
      entry.running_balance !== undefined && entry.running_balance !== null
  );

  if (isLoading) {
    return <LoadingState message={t('common.loading')} />;
  }

  if (error || !party) {
    return (
      <div className="space-y-4">
        <Link to={backRoute} className="inline-block">
          <Button variant="ghost" leftIcon={ArrowLeft}>
            {backLabel}
          </Button>
        </Link>
        <ErrorState
          title={t('khata.ledger.notFoundTitle')}
          description={t('khata.ledger.notFoundDesc')}
          onRetry={loadLedger}
          retryLabel={t('common.retry')}
        />
      </div>
    );
  }

  const outstanding = Number(party.outstanding_balance || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to={backRoute}>
          <Button variant="ghost" size="sm" leftIcon={ArrowLeft}>
            {backLabel}
          </Button>
        </Link>

        <Link to={ROUTES.KHATA}>
          <Button variant="outline" size="sm" leftIcon={BookOpen}>
            {t('khata.backToKhata')}
          </Button>
        </Link>
      </div>

      {/* Party Summary & Record Payment Header */}
      <Card>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-primary uppercase">
                {t('khata.ledger.title')}
              </p>
              <h2 className="text-2xl font-bold text-text-primary">
                {party.name}
              </h2>
              {party.phone && (
                <p className="flex items-center gap-1.5 text-sm text-text-secondary">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {INDIA_COUNTRY_CODE} {party.phone}
                  </span>
                </p>
              )}
              {party.notes && (
                <p className="text-sm text-text-secondary">{party.notes}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:items-end">
            <div className="rounded-xl bg-warm-white px-4 py-2.5 border border-border-light sm:text-right">
              <p className="text-xs font-semibold text-text-secondary">
                {t('khata.ledger.totalOutstanding')}
              </p>
              <p
                className={cn(
                  'text-2xl font-bold',
                  outstanding > 0
                    ? isSupplier
                      ? 'text-warning'
                      : 'text-deep-teal'
                    : 'text-success'
                )}
              >
                {outstanding > 0
                  ? `₹${outstanding.toLocaleString('en-IN')}`
                  : t('khata.settledLabel')}
              </p>
            </div>

            <Button
              size="md"
              leftIcon={IndianRupee}
              onClick={() => setIsPaymentOpen(true)}
            >
              {t('khata.recordPayment')}
            </Button>
          </div>
        </div>
      </Card>

      {/* Ledger Entries */}
      <Card title={t('khata.ledger.entriesTitle')}>
        {entries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={t('khata.ledger.emptyEntriesTitle')}
            description={t('khata.ledger.emptyEntriesDesc')}
            className="border-0 bg-warm-white"
          />
        ) : (
          <>
            {/* Mobile card layout */}
            <ul className="space-y-3 sm:hidden">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-border-light bg-warm-white p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
                    <span className="font-semibold">{entry.date}</span>
                    {entry.payment_mode && (
                      <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold border border-border-light">
                        {t(`transactionDraft.paymentModes.${entry.payment_mode}`)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-text-primary">
                    {entry.description}
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-sm">
                    <div>
                      <span className="text-xs text-text-secondary block">
                        {t('khata.ledger.debit')}
                      </span>
                      <span className="font-bold text-text-primary">
                        {Number(entry.debit) > 0
                          ? `₹${Number(entry.debit).toLocaleString('en-IN')}`
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-text-secondary block">
                        {t('khata.ledger.credit')}
                      </span>
                      <span className="font-bold text-success">
                        {Number(entry.credit) > 0
                          ? `₹${Number(entry.credit).toLocaleString('en-IN')}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                  {entry.running_balance !== undefined &&
                    entry.running_balance !== null && (
                      <div className="border-t border-border-light pt-2 flex items-center justify-between text-sm">
                        <span className="text-xs font-semibold text-text-secondary">
                          {t('khata.ledger.runningBalance')}
                        </span>
                        <span className="font-bold text-deep-teal">
                          ₹{Number(entry.running_balance).toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                </li>
              ))}
            </ul>

            {/* Desktop table layout */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-light text-xs font-semibold text-text-secondary uppercase">
                    <th className="py-3 pr-4">{t('khata.ledger.date')}</th>
                    <th className="py-3 pr-4">
                      {t('khata.ledger.description')}
                    </th>
                    <th className="py-3 pr-4 text-right">
                      {t('khata.ledger.debit')}
                    </th>
                    <th className="py-3 pr-4 text-right">
                      {t('khata.ledger.credit')}
                    </th>
                    {hasRunningBalance && (
                      <th className="py-3 text-right">
                        {t('khata.ledger.runningBalance')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3.5 pr-4 whitespace-nowrap font-medium text-text-secondary">
                        {entry.date}
                      </td>
                      <td className="py-3.5 pr-4 text-text-primary">
                        <p className="font-medium">{entry.description}</p>
                        {entry.payment_mode && (
                          <span className="text-xs text-text-secondary">
                            {t(`transactionDraft.paymentModes.${entry.payment_mode}`)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-right whitespace-nowrap font-semibold text-text-primary">
                        {Number(entry.debit) > 0
                          ? `₹${Number(entry.debit).toLocaleString('en-IN')}`
                          : '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-right whitespace-nowrap font-semibold text-success">
                        {Number(entry.credit) > 0
                          ? `₹${Number(entry.credit).toLocaleString('en-IN')}`
                          : '—'}
                      </td>
                      {hasRunningBalance && (
                        <td className="py-3.5 text-right whitespace-nowrap font-bold text-deep-teal">
                          {entry.running_balance !== undefined &&
                          entry.running_balance !== null
                            ? `₹${Number(entry.running_balance).toLocaleString('en-IN')}`
                            : '—'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <RecordPaymentModal
        isOpen={isPaymentOpen}
        defaultParty={party}
        defaultTransactionId={party.primary_transaction_id}
        onClose={() => setIsPaymentOpen(false)}
        onSuccess={loadLedger}
      />
    </div>
  );
}

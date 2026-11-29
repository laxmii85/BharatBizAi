import { useState } from 'react';
import { BookOpen, IndianRupee, Truck, Users } from 'lucide-react';
import { Button, Card } from '../components/common';
import {
  AddPartyModal,
  PartyListSection,
  RecordPaymentModal,
} from '../components/khata';
import { useParties } from '../hooks/useParties';
import { useTranslation } from '../i18n/useTranslation';
import { cn } from '../utils/cn';

/**
 * Digital Khata Home: backend summary totals, counts, search, and Customer/Supplier tabs.
 */
export function KhataPage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState('customer');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);

  const { parties, summary, isLoading, error, reload } = useParties({
    type: activeTab,
    search: searchQuery,
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary">
                {t('khata.title')}
              </h2>
              <p className="text-base text-text-secondary">
                {t('khata.subtitle')}
              </p>
            </div>
          </div>

          <Button
            size="md"
            variant="secondary"
            leftIcon={IndianRupee}
            disabled={parties.length === 0}
            onClick={() => setIsPaymentOpen(true)}
            className="shrink-0"
          >
            {t('khata.recordPayment')}
          </Button>
        </div>
      </Card>

      {/* Backend-supplied Khata Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="sm" variant="mint">
          <p className="text-xs font-semibold text-deep-teal uppercase">
            {t('khata.customersOwe')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-deep-teal">
            ₹{Number(summary.total_customer_receivable || 0).toLocaleString('en-IN')}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs font-semibold text-text-secondary uppercase">
            {t('khata.youOweSuppliers')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-warning">
            ₹{Number(summary.total_supplier_payable || 0).toLocaleString('en-IN')}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs font-semibold text-text-secondary uppercase">
            {t('khata.customerCount')}
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-2xl font-bold text-text-primary">
            <Users className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{summary.customer_count ?? 0}</span>
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs font-semibold text-text-secondary uppercase">
            {t('khata.supplierCount')}
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-2xl font-bold text-text-primary">
            <Truck className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>{summary.supplier_count ?? 0}</span>
          </p>
        </Card>
      </div>

      {/* Customer & Supplier Tabs + Listing */}
      <Card>
        <div
          role="tablist"
          aria-label={t('khata.title')}
          className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border border-border-light bg-warm-white p-1.5 sm:max-w-md"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'customer'}
            onClick={() => setActiveTab('customer')}
            className={cn(
              'flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
              activeTab === 'customer'
                ? 'bg-primary text-white'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{t('khata.customersTab')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'supplier'}
            onClick={() => setActiveTab('supplier')}
            className={cn(
              'flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
              activeTab === 'supplier'
                ? 'bg-primary text-white'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Truck className="h-4 w-4" aria-hidden="true" />
            <span>{t('khata.suppliersTab')}</span>
          </button>
        </div>

        <PartyListSection
          partyType={activeTab}
          parties={parties}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          isLoading={isLoading}
          error={error}
          onRetry={reload}
          onAddClick={() => setIsAddOpen(true)}
        />
      </Card>

      <AddPartyModal
        isOpen={isAddOpen}
        partyType={activeTab}
        onClose={() => setIsAddOpen(false)}
        onCreated={reload}
      />

      <RecordPaymentModal
        isOpen={isPaymentOpen}
        parties={parties}
        onClose={() => setIsPaymentOpen(false)}
        onSuccess={reload}
      />
    </div>
  );
}

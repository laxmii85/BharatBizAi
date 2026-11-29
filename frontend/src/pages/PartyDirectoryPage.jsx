import { useState } from 'react';
import { Truck, Users } from 'lucide-react';
import { Card } from '../components/common';
import { AddPartyModal, PartyListSection } from '../components/khata';
import { useParties } from '../hooks/useParties';
import { useTranslation } from '../i18n/useTranslation';

/**
 * Shared directory page for Customers and Suppliers.
 */
export function PartyDirectoryPage({ partyType }) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);

  const isSupplier = partyType === 'supplier';
  const Icon = isSupplier ? Truck : Users;

  const { parties, summary, isLoading, error, reload } = useParties({
    type: partyType,
    search: searchQuery,
  });

  const totalAmount = isSupplier
    ? summary.total_supplier_payable
    : summary.total_customer_receivable;

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-soft-mint text-deep-teal">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-text-primary">
              {isSupplier ? t('nav.suppliers') : t('nav.customers')}
            </h2>
            <p className="text-sm text-text-secondary">
              {isSupplier ? t('khata.youOweSuppliers') : t('khata.customersOwe')}:{' '}
              <strong className={isSupplier ? 'text-warning' : 'text-deep-teal'}>
                ₹{Number(totalAmount || 0).toLocaleString('en-IN')}
              </strong>
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <PartyListSection
          partyType={partyType}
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
        partyType={partyType}
        onClose={() => setIsAddOpen(false)}
        onCreated={reload}
      />
    </div>
  );
}

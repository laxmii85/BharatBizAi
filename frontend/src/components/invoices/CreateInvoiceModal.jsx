import { useEffect, useState } from 'react';
import { AlertCircle, Calculator, Check, Plus, Trash2 } from 'lucide-react';
import { Button, Input, Modal } from '../common';
import { invoiceService } from '../../services/invoiceService';
import { useToast } from '../../hooks/useToast';
import { useTranslation } from '../../i18n/useTranslation';

function getTodayIsoDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createEmptyItem() {
  return { name: '', quantity: 1, unit_price: '', tax_rate: '' };
}

/**
 * Create Invoice modal. Relies on invoiceService.calculateInvoice / createInvoice
 * for backend-computed totals rather than inventing GST formulas in the frontend.
 */
export function CreateInvoiceModal({ isOpen, onClose, onCreated }) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [items, setItems] = useState([createEmptyItem()]);
  const [calculatedTotals, setCalculatedTotals] = useState(null);

  const [errorMsg, setErrorMsg] = useState('');
  const [isCalculating, setIsCalculating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCustomerName('');
      setCustomerPhone('');
      setDate(getTodayIsoDate());
      setItems([createEmptyItem()]);
      setCalculatedTotals(null);
      setErrorMsg('');
      setIsCalculating(false);
      setIsSaving(false);
    }
  }, [isOpen]);

  const updateItem = (index, field, value) => {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
    setCalculatedTotals(null);
    if (errorMsg) setErrorMsg('');
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
    setCalculatedTotals(null);
  };

  const removeItemRow = (index) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
    setCalculatedTotals(null);
  };

  const getValidItems = () => {
    const valid = items.every(
      (item) =>
        item.name.trim() &&
        Number(item.quantity) > 0 &&
        Number(item.unit_price) >= 0 &&
        item.unit_price !== ''
    );
    return valid ? items : null;
  };

  const handleCalculate = async () => {
    const validItems = getValidItems();
    if (!validItems) {
      setErrorMsg(t('invoices.createModal.errors.itemsRequired'));
      return;
    }

    setIsCalculating(true);
    setErrorMsg('');
    try {
      const totals = await invoiceService.calculateInvoice({
        items: validItems,
      });
      setCalculatedTotals(totals);
    } catch {
      setErrorMsg(t('invoices.createModal.errors.saveFailed'));
    } finally {
      setIsCalculating(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!customerName.trim()) {
      setErrorMsg(t('invoices.createModal.errors.customerRequired'));
      return;
    }
    const validItems = getValidItems();
    if (!validItems) {
      setErrorMsg(t('invoices.createModal.errors.itemsRequired'));
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      const created = await invoiceService.createInvoice({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        date,
        items: validItems,
      });

      showToast({
        type: 'success',
        title: t('invoices.createButton'),
        message: t('invoices.createModal.createdToast'),
      });
      onCreated?.(created);
      onClose();
    } catch {
      setErrorMsg(t('invoices.createModal.errors.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('invoices.createModal.title')}
      description={t('invoices.createModal.subtitle')}
      closeLabel={t('common.close')}
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto pr-1" noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label={`${t('invoices.createModal.customerNameLabel')} *`}
            placeholder={t('invoices.createModal.customerNamePlaceholder')}
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
          />

          <Input
            label={t('invoices.createModal.customerPhoneLabel')}
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
          />

          <Input
            label={t('invoices.createModal.dateLabel')}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        {/* Line Items */}
        <div className="space-y-3 border-t border-border-light pt-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-deep-teal">
              {t('invoices.createModal.itemsTitle')}
            </p>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Plus}
              onClick={addItemRow}
            >
              {t('invoices.createModal.addItem')}
            </Button>
          </div>

          {items.map((item, idx) => (
            <div
              key={idx}
              className="grid gap-2.5 rounded-xl border border-border-light bg-warm-white p-3 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-5">
                <Input
                  label={t('invoices.createModal.itemName')}
                  placeholder={t('invoices.createModal.itemPlaceholder')}
                  value={item.name}
                  onChange={(e) => updateItem(idx, 'name', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label={t('invoices.createModal.qty')}
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label={t('invoices.createModal.unitPrice')}
                  type="number"
                  min="0"
                  value={item.unit_price}
                  onChange={(e) => updateItem(idx, 'unit_price', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label={t('invoices.createModal.taxRate')}
                  type="number"
                  min="0"
                  value={item.tax_rate}
                  onChange={(e) => updateItem(idx, 'tax_rate', e.target.value)}
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  disabled={items.length <= 1}
                  onClick={() => removeItemRow(idx)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border-light bg-surface text-error hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Backend Calculation Result Preview */}
        <div className="flex flex-col gap-3 rounded-xl border border-border-light bg-warm-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={Calculator}
            loading={isCalculating}
            onClick={handleCalculate}
          >
            {isCalculating
              ? t('invoices.createModal.calculating')
              : t('invoices.createModal.calculateButton')}
          </Button>

          {calculatedTotals && (
            <div className="flex flex-wrap gap-4 text-sm">
              <span>
                {t('invoices.createModal.subtotal')}:{' '}
                <strong>
                  ₹{Number(calculatedTotals.subtotal || 0).toLocaleString('en-IN')}
                </strong>
              </span>
              <span>
                {t('invoices.createModal.taxTotal')}:{' '}
                <strong>
                  ₹{Number(calculatedTotals.tax_amount || 0).toLocaleString('en-IN')}
                </strong>
              </span>
              <span className="text-deep-teal">
                {t('invoices.createModal.grandTotal')}:{' '}
                <strong className="text-base">
                  ₹{Number(calculatedTotals.total || 0).toLocaleString('en-IN')}
                </strong>
              </span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-error/30 bg-red-50 px-3 py-2.5 text-sm font-medium text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border-light pt-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" leftIcon={Check} loading={isSaving}>
            {isSaving
              ? t('invoices.createModal.saving')
              : t('invoices.createModal.saveButton')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

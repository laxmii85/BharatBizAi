import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  FileText,
  Package,
  Plus,
  Trash2,
  Truck,
  UserPlus,
  Warehouse,
} from 'lucide-react';
import { Button, Input } from '../common';
import apiClient from '../../services/apiClient';
import { cn } from '../../utils/cn';

const FORM_META = {
  customer: { title: 'Add Customer Form', icon: UserPlus },
  supplier: { title: 'Add Supplier Form', icon: Truck },
  product: { title: 'Add Product Form', icon: Package },
  inventory: { title: 'Inventory Stock Movement', icon: Warehouse },
  invoice: { title: 'Invoice Draft Form', icon: FileText },
};

/**
 * Dynamic in-chat business form card for Customer, Supplier, Product,
 * Inventory Movement, and Invoice drafts.
 */
export function DynamicActionFormCard({
  draft,
  isGuest,
  onUpdateDraft,
  onConfirmSave,
  onCancelDraft,
}) {
  const [products, setProducts] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  const formType = draft.form_type || 'customer';
  const meta = FORM_META[formType] || FORM_META.customer;
  const Icon = meta.icon;

  const status = draft.uiStatus || 'draft'; // 'draft' | 'saved' | 'failed' | 'cancelled'
  const isSaved = status === 'saved';
  const isCancelled = status === 'cancelled';
  const isFailed = status === 'failed';
  const isReadOnly = isSaved || isCancelled;

  useEffect(() => {
    if (formType === 'inventory' && !isGuest && products.length === 0) {
      apiClient
        .get('/products')
        .then((res) => setProducts(Array.isArray(res.data) ? res.data : []))
        .catch(() => {});
    }
  }, [formType, isGuest, products.length]);

  const handleChange = (field, value) => {
    onUpdateDraft({
      [field]: value,
      uiStatus: isFailed ? 'draft' : status,
      errorMessage: '',
    });
  };

  const handleInvoiceItemChange = (index, field, value) => {
    const nextItems = (draft.items || []).map((item, idx) =>
      idx === index ? { ...item, [field]: value } : item
    );
    handleChange('items', nextItems);
  };

  const handleAddInvoiceItem = () => {
    handleChange('items', [
      ...(draft.items || []),
      { product_id: null, name: '', quantity: 1, unit: 'pcs', unit_price: 0, tax_rate: 0 },
    ]);
  };

  const handleRemoveInvoiceItem = (index) => {
    if ((draft.items || []).length <= 1) return;
    handleChange(
      'items',
      (draft.items || []).filter((_, idx) => idx !== index)
    );
  };

  const validate = () => {
    if (formType === 'customer' || formType === 'supplier') {
      return Boolean((draft.name || '').trim());
    }
    if (formType === 'product') {
      return Boolean((draft.name || '').trim());
    }
    if (formType === 'inventory') {
      return Boolean(draft.product_id) && Number(draft.quantity) > 0;
    }
    if (formType === 'invoice') {
      return (
        Boolean((draft.customer_name || '').trim()) &&
        Array.isArray(draft.items) &&
        draft.items.length > 0 &&
        draft.items.every((it) => (it.name || '').trim() && Number(it.quantity) > 0)
      );
    }
    return true;
  };

  const handleConfirm = async () => {
    if (isReadOnly || isSaving) return;
    if (!validate()) {
      handleChange('errorMessage', 'Please fill in all required fields with valid values.');
      return;
    }
    setIsSaving(true);
    try {
      await onConfirmSave(draft);
    } finally {
      setIsSaving(false);
    }
  };

  const invoiceTotals = (draft.items || []).reduce(
    (acc, it) => {
      const qty = Number(it.quantity || 0);
      const price = Number(it.unit_price || 0);
      const taxRate = Number(it.tax_rate || 0);
      const sub = qty * price;
      const tax = (sub * taxRate) / 100;
      return {
        subtotal: acc.subtotal + sub,
        tax: acc.tax + tax,
        total: acc.total + sub + tax,
      };
    },
    { subtotal: 0, tax: 0, total: 0 }
  );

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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-soft-mint text-primary">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-sm font-bold text-text-primary">{meta.title}</span>
        </div>

        {isSaved ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-mint px-3 py-1 text-xs font-bold text-success">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Saved
          </span>
        ) : isCancelled ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-text-secondary">
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            Cancelled
          </span>
        ) : isFailed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-error">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Failed
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ai-accent px-3 py-1 text-xs font-bold text-deep-teal">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {isSaving ? 'Saving...' : 'Pending Confirmation'}
          </span>
        )}
      </div>

      {draft.errorMessage && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-xl border border-error/30 bg-red-50 px-3 py-2 text-xs font-medium text-error"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{draft.errorMessage}</span>
        </div>
      )}

      {(formType === 'customer' || formType === 'supplier') && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={formType === 'supplier' ? 'Supplier Name *' : 'Customer Name *'}
            value={draft.name || ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('name', e.target.value)}
          />
          <Input
            label="Mobile Number"
            value={draft.phone || ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('phone', e.target.value)}
          />
          <div className="sm:col-span-2">
            <Input
              label="Notes / Address"
              value={draft.notes || ''}
              disabled={isReadOnly}
              onChange={(e) => handleChange('notes', e.target.value)}
            />
          </div>
        </div>
      )}

      {formType === 'product' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Product Name *"
            value={draft.name || ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('name', e.target.value)}
          />
          <Input
            label="Category"
            value={draft.category || 'General'}
            disabled={isReadOnly}
            onChange={(e) => handleChange('category', e.target.value)}
          />
          <Input
            label="Selling Price (₹)"
            type="number"
            value={draft.selling_price ?? ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('selling_price', e.target.value)}
          />
          <Input
            label="Cost Price (₹)"
            type="number"
            value={draft.cost_price ?? ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('cost_price', e.target.value)}
          />
          <Input
            label="Opening Stock"
            type="number"
            value={draft.stock_qty ?? '0'}
            disabled={isReadOnly}
            onChange={(e) => handleChange('stock_qty', e.target.value)}
          />
          <Input
            label="Unit (kg, pcs, ltr)"
            value={draft.unit || 'pcs'}
            disabled={isReadOnly}
            onChange={(e) => handleChange('unit', e.target.value)}
          />
          <Input
            label="GST Rate (%)"
            type="number"
            value={draft.gst_rate ?? '0'}
            disabled={isReadOnly}
            onChange={(e) => handleChange('gst_rate', e.target.value)}
          />
          <Input
            label="Low-Stock Threshold"
            type="number"
            value={draft.low_stock_threshold ?? '5'}
            disabled={isReadOnly}
            onChange={(e) => handleChange('low_stock_threshold', e.target.value)}
          />
        </div>
      )}

      {formType === 'inventory' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-text-primary">Product *</label>
            {products.length > 0 ? (
              <select
                value={draft.product_id || ''}
                disabled={isReadOnly}
                onChange={(e) => {
                  const sel = products.find((p) => String(p.id) === e.target.value);
                  onUpdateDraft({
                    product_id: sel ? sel.id : null,
                    product_name: sel ? sel.name : '',
                    unit: sel ? sel.unit : draft.unit,
                    current_stock: sel ? sel.stock_qty : null,
                  });
                }}
                className="min-h-11 rounded-xl border border-border-light bg-surface px-3 py-2 text-sm text-text-primary"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stock_qty} {p.unit})
                  </option>
                ))}
              </select>
            ) : (
              <Input
                value={draft.product_name || ''}
                disabled={isReadOnly}
                onChange={(e) => handleChange('product_name', e.target.value)}
              />
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-text-primary">Movement Type</label>
            <select
              value={draft.movement_type || 'adjustment'}
              disabled={isReadOnly}
              onChange={(e) => handleChange('movement_type', e.target.value)}
              className="min-h-11 rounded-xl border border-border-light bg-surface px-3 py-2 text-sm text-text-primary"
            >
              <option value="in">Stock In (+)</option>
              <option value="out">Stock Out (-)</option>
              <option value="adjustment">Set Exact Stock</option>
            </select>
          </div>
          <Input
            label={`Quantity (${draft.unit || 'pcs'}) *`}
            type="number"
            value={draft.quantity ?? ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('quantity', e.target.value)}
          />
          <Input
            label="Reason / Notes"
            value={draft.notes || ''}
            disabled={isReadOnly}
            onChange={(e) => handleChange('notes', e.target.value)}
          />
        </div>
      )}

      {formType === 'invoice' && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Customer Name *"
              value={draft.customer_name || ''}
              disabled={isReadOnly}
              onChange={(e) => handleChange('customer_name', e.target.value)}
            />
            <Input
              label="Invoice Date"
              type="date"
              value={draft.invoice_date || ''}
              disabled={isReadOnly}
              onChange={(e) => handleChange('invoice_date', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                Invoice Items
              </p>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={handleAddInvoiceItem}
                  className="inline-flex items-center gap-1 rounded-lg border border-border-light bg-surface px-2.5 py-1 text-xs font-semibold text-primary hover:bg-soft-mint/50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Row
                </button>
              )}
            </div>

            {(draft.items || []).map((item, idx) => (
              <div
                key={idx}
                className="grid gap-2 rounded-xl border border-border-light bg-surface p-2.5 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-4">
                  <Input
                    label="Item"
                    value={item.name || ''}
                    disabled={isReadOnly}
                    onChange={(e) => handleInvoiceItemChange(idx, 'name', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Qty"
                    type="number"
                    value={item.quantity ?? 1}
                    disabled={isReadOnly}
                    onChange={(e) => handleInvoiceItemChange(idx, 'quantity', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Rate (₹)"
                    type="number"
                    value={item.unit_price ?? 0}
                    disabled={isReadOnly}
                    onChange={(e) => handleInvoiceItemChange(idx, 'unit_price', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="GST %"
                    type="number"
                    value={item.tax_rate ?? 0}
                    disabled={isReadOnly}
                    onChange={(e) => handleInvoiceItemChange(idx, 'tax_rate', e.target.value)}
                  />
                </div>
                <div className="flex justify-end sm:col-span-1">
                  {!isReadOnly && (draft.items || []).length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveInvoiceItem(idx)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-text-secondary hover:bg-red-50 hover:text-error cursor-pointer"
                      aria-label="Remove row"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-light bg-surface px-3 py-2 text-xs font-semibold text-text-primary">
            <span>Subtotal: ₹{invoiceTotals.subtotal.toFixed(2)}</span>
            <span>GST: ₹{invoiceTotals.tax.toFixed(2)}</span>
            <span className="text-sm font-bold text-deep-teal">
              Grand Total: ₹{invoiceTotals.total.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {!isReadOnly && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Button
            size="md"
            variant="primary"
            leftIcon={CheckCircle2}
            onClick={handleConfirm}
            isLoading={isSaving}
          >
            Confirm & Save
          </Button>
          <Button
            size="md"
            variant="ghost"
            leftIcon={Ban}
            onClick={() => onCancelDraft?.()}
            disabled={isSaving}
          >
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}

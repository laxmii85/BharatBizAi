import { useEffect, useState } from 'react';
import { AlertTriangle, Minus, Package, Plus } from 'lucide-react';
import { Button, Card, EmptyState, Input, LoadingState } from '../components/common';
import { productService } from '../services/productService';
import { useToast } from '../hooks/useToast';
import { useTranslation } from '../i18n/useTranslation';

export function ProductsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [unit, setUnit] = useState('pcs');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [gstRate, setGstRate] = useState('0');
  const [stockQty, setStockQty] = useState('0');
  const [lowThreshold, setLowThreshold] = useState('5');

  const loadProducts = async () => {
    setIsLoading(true);
    try {
      const items = await productService.listProducts();
      setProducts(items);
    } catch {
      showToast({ type: 'error', title: t('products.toastTitle'), message: t('products.loadError') });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    try {
      await productService.createProduct({
        name: name.trim(),
        category: category.trim() || 'General',
        unit: unit.trim() || 'pcs',
        selling_price: Number(sellingPrice || 0),
        cost_price: costPrice ? Number(costPrice) : null,
        gst_rate: Number(gstRate || 0),
        stock_qty: Number(stockQty || 0),
        low_stock_threshold: Number(lowThreshold || 5),
      });
      setName('');
      setSellingPrice('');
      setCostPrice('');
      setStockQty('0');
      showToast({ type: 'success', title: t('products.toastTitle'), message: t('products.addedSuccess') });
      await loadProducts();
    } catch {
      showToast({ type: 'error', title: t('products.toastTitle'), message: t('products.addError') });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdjust = async (productId, movementType) => {
    try {
      await productService.adjustStock(productId, {
        movement_type: movementType,
        quantity: 1,
        notes: `Quick ${movementType} from Inventory`,
      });
      await loadProducts();
    } catch {
      showToast({ type: 'error', title: t('products.toastTitle'), message: t('products.stockUpdateError') });
    }
  };

  const lowCount = products.filter((p) => p.is_low_stock).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">{t('products.title')}</h1>
          <p className="text-sm text-text-secondary">
            {t('products.subtitle')}
          </p>
        </div>
        {lowCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-amber-50 px-3 py-1 text-xs font-semibold text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {lowCount} {lowCount > 1 ? t('products.lowStockAlertPlural') : t('products.lowStockAlertSingular')}
          </span>
        )}
      </div>

      <Card title={t('products.addProduct')} padding="md">
        <form onSubmit={handleAddProduct} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input label={t('products.productName')} value={name} onChange={(e) => setName(e.target.value)} required placeholder={t('products.productNamePlaceholder')} />
          <Input label={t('products.category')} value={category} onChange={(e) => setCategory(e.target.value)} placeholder={t('products.categoryPlaceholder')} />
          <Input label={t('products.sellingPrice')} type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} required placeholder="150" />
          <Input label={t('products.costPrice')} type="number" step="0.01" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} placeholder="120" />
          <Input label={t('products.openingStock')} type="number" step="0.01" value={stockQty} onChange={(e) => setStockQty(e.target.value)} />
          <Input label={t('products.unit')} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('products.unitPlaceholder')} />
          <Input label={t('products.gstRate')} type="number" step="0.01" value={gstRate} onChange={(e) => setGstRate(e.target.value)} />
          <Input label={t('products.lowStockAt')} type="number" step="0.01" value={lowThreshold} onChange={(e) => setLowThreshold(e.target.value)} />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <Button type="submit" leftIcon={Plus} disabled={isSubmitting}>
              {isSubmitting ? t('products.saving') : t('products.addProduct')}
            </Button>
          </div>
        </form>
      </Card>

      <Card title={t('products.currentInventory')} padding="md">
        {isLoading ? (
          <LoadingState message={t('products.loadingInventory')} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t('products.emptyTitle')}
            description={t('products.emptyDesc')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-light text-text-secondary">
                  <th className="py-2.5 pr-3 font-semibold">{t('products.colProduct')}</th>
                  <th className="py-2.5 pr-3 font-semibold">{t('products.colCategory')}</th>
                  <th className="py-2.5 pr-3 font-semibold">{t('products.colSellingPrice')}</th>
                  <th className="py-2.5 pr-3 font-semibold">{t('products.colGst')}</th>
                  <th className="py-2.5 pr-3 font-semibold">{t('products.colStock')}</th>
                  <th className="py-2.5 font-semibold">{t('products.colQuickAdjust')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-semibold text-text-primary">{p.name}</td>
                    <td className="py-2.5 pr-3 text-text-secondary">{p.category}</td>
                    <td className="py-2.5 pr-3">₹{Number(p.selling_price).toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pr-3">{p.gst_rate}%</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={
                          p.is_out_of_stock
                            ? 'font-bold text-error'
                            : p.is_low_stock
                              ? 'font-bold text-warning'
                              : 'font-semibold text-deep-teal'
                        }
                      >
                        {p.stock_qty} {p.unit}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="outline" leftIcon={Minus} onClick={() => handleAdjust(p.id, 'out')} aria-label={t('products.decreaseStock')} />
                        <Button size="sm" variant="outline" leftIcon={Plus} onClick={() => handleAdjust(p.id, 'in')} aria-label={t('products.increaseStock')} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

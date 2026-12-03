import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Product } from '../shared/types';

type ProductWithStock = Product & {
  totalStock: number;
  batchCount: number;
  earliestExpiry?: string;
  isLowStock: boolean;
};

export function InventoryPage() {
  const { session, hasPermission } = useAuth();
  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'rx' | 'otc' | 'low-stock'>('all');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductWithStock | null>(null);
  const [form, setForm] = useState({
    name: '',
    genericName: '',
    sku: '',
    barcode: '',
    strength: '',
    dosageForm: 'Tablet',
    packUnit: 'Strip of 10',
    category: 'General',
    rxRequired: false,
    purchaseCost: '10.00',
    sellingPrice: '15.00',
    taxPct: '5',
    reorderThreshold: '25',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ products: ProductWithStock[] }>('/api/products');
      setProducts(res.products);
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load product catalogue.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts, session?.store.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'rx' && !p.rxRequired) return false;
      if (filter === 'otc' && p.rxRequired) return false;
      if (filter === 'low-stock' && !p.isLowStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.genericName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, search, filter]);

  const openCreateModal = () => {
    setEditing(null);
    setFormError('');
    setForm({
      name: '',
      genericName: '',
      sku: '',
      barcode: '',
      strength: '',
      dosageForm: 'Tablet',
      packUnit: 'Strip of 10',
      category: 'General',
      rxRequired: false,
      purchaseCost: '10.00',
      sellingPrice: '15.00',
      taxPct: '5',
      reorderThreshold: '25',
    });
    setModalOpen(true);
  };

  const openEditModal = (p: ProductWithStock) => {
    setEditing(p);
    setFormError('');
    setForm({
      name: p.name,
      genericName: p.genericName,
      sku: p.sku,
      barcode: p.barcode,
      strength: p.strength,
      dosageForm: p.dosageForm,
      packUnit: p.packUnit,
      category: p.category,
      rxRequired: p.rxRequired,
      purchaseCost: String(p.purchaseCost),
      sellingPrice: String(p.sellingPrice),
      taxPct: String(p.taxPct),
      reorderThreshold: String(p.reorderThreshold),
    });
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        purchaseCost: Number(form.purchaseCost),
        sellingPrice: Number(form.sellingPrice),
        taxPct: Number(form.taxPct),
        reorderThreshold: Number(form.reorderThreshold),
      };
      if (editing) {
        await apiRequest(`/api/products/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setBanner({ type: 'success', text: `Updated ${form.name} (${form.sku}).` });
      } else {
        await apiRequest('/api/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setBanner({ type: 'success', text: `Added ${form.name} (${form.sku}) to product catalogue.` });
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err: any) {
      setFormError(err.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const toggleProductActive = async (p: ProductWithStock) => {
    try {
      await apiRequest(`/api/products/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !p.active }),
      });
      setBanner({
        type: 'success',
        text: `${p.name} marked ${!p.active ? 'Active' : 'Deactivated'}. Historical records remain intact.`,
      });
      await loadProducts();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to update product status.' });
    }
  };

  const activeCount = products.filter((p) => p.active).length;

  return (
    <AppShell
      title="Product Catalogue & Stock"
      subtitle={`${activeCount} active SKUs · Batch-level quantities & reorder thresholds`}
      headerActions={
        <div className="flex items-center gap-2">
          {hasPermission('inventory:manage') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
              <span>Add Medicine</span>
            </button>
          )}
          {hasPermission('pos:operate') && (
            <Link
              to="/pos"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">point_of_sale</span>
              <span>New POS Bill</span>
            </Link>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {banner && (
          <div
            role="status"
            className={`px-4 py-2.5 rounded-sm flex items-center justify-between ${
              banner.type === 'success'
                ? 'bg-success-container text-on-success-container'
                : 'bg-light-error-container text-light-on-error-container'
            }`}
          >
            <span className="font-body text-body-sm">{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="font-label text-label-sm underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-80">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                id="cat-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, generic, SKU, or barcode..."
                className="w-full pl-9 pr-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md focus:outline-none focus:border-light-primary"
              />
            </div>

            <div
              role="tablist"
              className="inline-flex items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant gap-1"
            >
              {([
                { key: 'all', label: 'All' },
                { key: 'rx', label: 'Rx' },
                { key: 'otc', label: 'OTC' },
                { key: 'low-stock', label: 'Low Stock' },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.key}
                  onClick={() => setFilter(tab.key)}
                  className={
                    filter === tab.key
                      ? 'px-3 py-1 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant font-label text-label-sm'
                      : 'px-3 py-1 rounded-xs text-light-on-surface-variant font-label text-label-sm'
                  }
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <span className="font-body text-body-sm text-light-on-surface-variant">
            Click any product to inspect batches &amp; stock ledger
          </span>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Product / Generic</th>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">SKU</th>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Class</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Price</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Total Stock</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Batches / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                      {loading ? 'Loading product catalogue...' : 'No products match your search criteria.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => (
                    <tr
                      key={p.id}
                      className={`hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low ${
                        !p.active ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex flex-col">
                          <Link
                            to={`/inventory/${p.id}`}
                            className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface hover:underline"
                          >
                            {p.name} {!p.active && '(Deactivated)'}
                          </Link>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {p.genericName} · {p.packUnit}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-mono-sm text-light-on-surface-variant">{p.sku}</td>
                      <td className="px-3 py-2.5">
                        <span
                          role="status"
                          className={
                            p.rxRequired
                              ? 'inline-flex px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                              : 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                          }
                        >
                          {p.rxRequired ? 'Rx' : 'OTC'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">
                        ${p.sellingPrice.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={`font-mono text-mono-sm tabular-nums ${
                            p.isLowStock ? 'text-light-error dark:text-dark-error' : ''
                          }`}
                        >
                          {p.isLowStock ? `${p.totalStock} / ${p.reorderThreshold} min` : `${p.totalStock} units`}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/inventory/${p.id}`}
                            className="px-2.5 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant hover:border-light-primary font-label text-label-sm text-light-primary dark:text-dark-primary whitespace-nowrap"
                          >
                            View {p.batchCount} {p.batchCount === 1 ? 'Lot' : 'Lots'}
                          </Link>
                          {hasPermission('inventory:manage') && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="px-2 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleProductActive(p)}
                                className="px-2 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                              >
                                {p.active ? 'Archive' : 'Activate'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add / Edit Medicine Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md">{editing ? `Edit ${editing.sku}` : 'Add Medicine to Catalogue'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Product Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Generic Name *</label>
                <input
                  required
                  value={form.genericName}
                  onChange={(e) => setForm({ ...form, genericName: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">SKU *</label>
                <input
                  required
                  disabled={Boolean(editing)}
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="SKU-XYZ-100"
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm disabled:opacity-60"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Barcode</label>
                <input
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Pack / Unit</label>
                <input
                  value={form.packUnit}
                  onChange={(e) => setForm({ ...form, packUnit: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Category</label>
                <input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Purchase Cost ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.purchaseCost}
                  onChange={(e) => setForm({ ...form, purchaseCost: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Selling Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.sellingPrice}
                  onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Reorder Min Qty</label>
                <input
                  type="number"
                  min="0"
                  value={form.reorderThreshold}
                  onChange={(e) => setForm({ ...form, reorderThreshold: e.target.value })}
                  className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 font-label text-label-sm">
                  <input
                    type="checkbox"
                    checked={form.rxRequired}
                    onChange={(e) => setForm({ ...form, rxRequired: e.target.checked })}
                  />
                  <span>Requires Pharmacist Rx Review</span>
                </label>
              </div>
            </div>
            {formError && (
              <div role="alert" className="px-3 py-2 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm">
                {formError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

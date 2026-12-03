import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Product, PurchaseOrder, Supplier } from '../shared/types';

export function PurchasingPage() {
  const { session, hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const createForProductId = searchParams.get('createFor');

  const [tab, setTab] = useState<'po-panel' | 'sup-panel'>('po-panel');
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New PO modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState('50');

  // New Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', licenseGstin: '', contactEmail: '', contactPhone: '', address: '' });

  const loadPurchasing = useCallback(async () => {
    try {
      const [poRes, supRes, prodRes] = await Promise.all([
        apiRequest<{ purchaseOrders: PurchaseOrder[] }>('/api/purchase-orders'),
        apiRequest<{ suppliers: Supplier[] }>('/api/suppliers'),
        apiRequest<{ products: Product[] }>('/api/products'),
      ]);
      setPurchaseOrders(poRes.purchaseOrders);
      setSuppliers(supRes.suppliers);
      setProducts(prodRes.products.filter((p) => p.active));
      const activeSups = supRes.suppliers.filter((s) => s.status === 'Active');
      if (activeSups[0] && !poSupplierId) setPoSupplierId(activeSups[0].id);
      if (createForProductId) {
        setPoProductId(createForProductId);
        setPoModalOpen(true);
      } else if (prodRes.products[0] && !poProductId) {
        setPoProductId(prodRes.products[0].id);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load purchasing data.' });
    }
  }, [createForProductId]);

  useEffect(() => {
    loadPurchasing();
  }, [loadPurchasing, session?.store.id]);

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const po = await apiRequest<PurchaseOrder>('/api/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: poSupplierId,
          lines: [{ productId: poProductId, orderedQty: Number(poQty) }],
          submitForApproval: true,
        }),
      });
      setBanner({ type: 'success', text: `Created ${po.poNumber} for ${po.supplierName}.` });
      setPoModalOpen(false);
      await loadPurchasing();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to create purchase order.' });
    }
  };

  const handlePoAction = async (poId: string, action: 'approve' | 'submit' | 'cancel') => {
    try {
      await apiRequest(`/api/purchase-orders/${poId}/${action}`, { method: 'POST' });
      setBanner({ type: 'success', text: `Purchase order updated (${action}).` });
      await loadPurchasing();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to update purchase order.' });
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const sup = await apiRequest<Supplier>('/api/suppliers', {
        method: 'POST',
        body: JSON.stringify(supForm),
      });
      setBanner({ type: 'success', text: `Supplier ${sup.name} added.` });
      setSupModalOpen(false);
      setSupForm({ name: '', licenseGstin: '', contactEmail: '', contactPhone: '', address: '' });
      await loadPurchasing();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to add supplier.' });
    }
  };

  const handleToggleSupplier = async (id: string) => {
    try {
      await apiRequest(`/api/suppliers/${id}/toggle`, { method: 'POST' });
      await loadPurchasing();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to update supplier.' });
    }
  };

  const nextReceivablePo = purchaseOrders.find(
    (p) => p.status === 'Pending Approval' || p.status === 'Approved' || p.status === 'Partial Receipt'
  );

  return (
    <AppShell
      title="Purchasing & Suppliers"
      subtitle="Manage purchase orders, supplier directory, and goods receipt intake"
      headerActions={
        <div className="flex items-center gap-2">
          {hasPermission('purchasing:manage') && (
            <button
              type="button"
              onClick={() => (tab === 'sup-panel' ? setSupModalOpen(true) : setPoModalOpen(true))}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-sm whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
              <span>{tab === 'sup-panel' ? 'Add Supplier' : 'New PO'}</span>
            </button>
          )}
          {hasPermission('grn:receive') && nextReceivablePo && (
            <Link
              to={`/goods-receipt/${nextReceivablePo.id}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">inventory</span>
              <span>Receive Delivery (GRN)</span>
            </Link>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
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

        {/* View Switcher */}
        <div
          role="tablist"
          className="inline-flex self-start items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'po-panel'}
            onClick={() => setTab('po-panel')}
            className={
              tab === 'po-panel'
                ? 'px-3 py-1.5 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm'
                : 'px-3 py-1.5 rounded-xs text-light-on-surface-variant font-label text-label-sm'
            }
          >
            Purchase Orders ({purchaseOrders.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sup-panel'}
            onClick={() => setTab('sup-panel')}
            className={
              tab === 'sup-panel'
                ? 'px-3 py-1.5 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm'
                : 'px-3 py-1.5 rounded-xs text-light-on-surface-variant font-label text-label-sm'
            }
          >
            Supplier Directory ({suppliers.length})
          </button>
        </div>

        {tab === 'po-panel' ? (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">PO Reference</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Supplier</th>
                    <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Lines</th>
                    <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Total</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                    <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {purchaseOrders.map((po) => (
                    <tr key={po.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                      <td className="px-3 py-2.5 font-mono text-mono-sm">{po.poNumber}</td>
                      <td className="px-3 py-2.5 font-title text-title-sm">{po.supplierName}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">{po.lines.length}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">
                        ${po.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          role="status"
                          className={
                            po.status === 'Received' || po.status === 'Approved'
                              ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                              : po.status === 'Cancelled'
                              ? 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                              : 'inline-flex px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                          }
                        >
                          {po.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {po.status === 'Draft' && hasPermission('purchasing:manage') && (
                            <button
                              type="button"
                              onClick={() => handlePoAction(po.id, 'submit')}
                              className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm"
                            >
                              Submit
                            </button>
                          )}
                          {po.status === 'Pending Approval' && hasPermission('purchasing:approve') && (
                            <button
                              type="button"
                              onClick={() => handlePoAction(po.id, 'approve')}
                              className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm"
                            >
                              Approve
                            </button>
                          )}
                          {(po.status === 'Approved' || po.status === 'Pending Approval' || po.status === 'Partial Receipt') &&
                            hasPermission('grn:receive') && (
                              <Link
                                to={`/goods-receipt/${po.id}`}
                                className={
                                  po.status === 'Partial Receipt'
                                    ? 'px-2.5 py-1 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm'
                                    : 'px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm'
                                }
                              >
                                {po.status === 'Partial Receipt' ? 'Complete GRN' : 'Receive'}
                              </Link>
                            )}
                          {po.status === 'Received' && (
                            <Link
                              to={`/goods-receipt/${po.id}`}
                              className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm"
                            >
                              View GRN
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Supplier</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">License / GSTIN</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Contact</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                    {hasPermission('purchasing:manage') && (
                      <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2.5 font-title text-title-sm">{s.name}</td>
                      <td className="px-3 py-2.5 font-mono text-mono-sm">{s.licenseGstin}</td>
                      <td className="px-3 py-2.5 font-body text-body-sm">{s.contactEmail}</td>
                      <td className="px-3 py-2.5">
                        <span
                          role="status"
                          className={
                            s.status === 'Active'
                              ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                              : 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                          }
                        >
                          {s.status}
                        </span>
                      </td>
                      {hasPermission('purchasing:manage') && (
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleSupplier(s.id)}
                            className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm"
                          >
                            {s.status === 'Active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Create PO Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePo}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4"
          >
            <h3 className="font-title text-title-md">Create Purchase Order</h3>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm">Active Supplier</label>
              <select
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
              >
                {suppliers
                  .filter((s) => s.status === 'Active')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm">Medicine</label>
              <select
                value={poProductId}
                onChange={(e) => setPoProductId(e.target.value)}
                className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) · Cost ${p.purchaseCost.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm">Order Quantity</label>
              <input
                type="number"
                min={1}
                required
                value={poQty}
                onChange={(e) => setPoQty(e.target.value)}
                className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="px-3 py-1.5 rounded-sm border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Submit PO
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Supplier Modal */}
      {supModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSupplier}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-3"
          >
            <h3 className="font-title text-title-md">Add Supplier</h3>
            <input
              required
              placeholder="Supplier Legal Name"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
            />
            <input
              required
              placeholder="Drug License / GSTIN"
              value={supForm.licenseGstin}
              onChange={(e) => setSupForm({ ...supForm, licenseGstin: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm"
            />
            <input
              type="email"
              placeholder="Orders Email"
              value={supForm.contactEmail}
              onChange={(e) => setSupForm({ ...supForm, contactEmail: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
            />
            <input
              placeholder="Phone"
              value={supForm.contactPhone}
              onChange={(e) => setSupForm({ ...supForm, contactPhone: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setSupModalOpen(false)}
                className="px-3 py-1.5 rounded-sm border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

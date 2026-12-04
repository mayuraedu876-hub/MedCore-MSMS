import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Batch, Product, StockMovement } from '../shared/types';

export function ProductDetailPage() {
  const { id } = useParams();
  const { session, hasPermission } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [adjustModalBatch, setAdjustModalBatch] = useState<Batch | null>(null);
  const [delta, setDelta] = useState('0');
  const [reason, setReason] = useState('');

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiRequest<{ product: Product; batches: Batch[]; movements: StockMovement[] }>(`/api/products/${id}`);
      setProduct(res.product);
      setBatches(res.batches);
      setMovements(res.movements);
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load product batch ledger.' });
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, session?.store.id]);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModalBatch) return;
    try {
      await apiRequest(`/api/batches/${adjustModalBatch.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ delta: Number(delta), reason }),
      });
      setBanner({ type: 'success', text: `Stock count adjustment posted for batch ${adjustModalBatch.batchNumber}.` });
      setAdjustModalBatch(null);
      setDelta('0');
      setReason('');
      await loadDetail();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Adjustment rejected.' });
    }
  };

  const handleToggleBatchStatus = async (batch: Batch) => {
    const nextStatus = batch.status === 'Blocked' ? 'Available' : 'Blocked';
    try {
      await apiRequest(`/api/batches/${batch.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: nextStatus,
          reason: nextStatus === 'Blocked' ? 'Manual pharmacist/inventory quarantine' : 'Cleared after inspection',
        }),
      });
      setBanner({ type: 'success', text: `Batch ${batch.batchNumber} marked ${nextStatus}.` });
      await loadDetail();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to update batch status.' });
    }
  };

  return (
    <AppShell
      title={product?.name || 'Product Batch & Ledger'}
      subtitle={
        product
          ? `${product.sku} · ${product.genericName} · ${product.rxRequired ? 'Rx Required' : 'OTC'} · Reorder Min: ${product.reorderThreshold}`
          : 'Loading batch-level inventory and stock movement ledger'
      }
      headerActions={
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
          <span>Catalogue</span>
        </Link>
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

        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-md">Active &amp; Near-Expiry Batches (FEFO Order)</h2>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Batch ID</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Expiry</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Supplier / Location</th>
                    <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">On Hand</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                    {hasPermission('inventory:adjust') && (
                      <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-body text-body-sm text-light-on-surface-variant">
                        No batches recorded for this branch.
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => {
                      const daysLeft = Math.ceil(
                        (new Date(b.expiryDate + 'T00:00:00Z').getTime() - new Date('2026-12-02T12:00:00Z').getTime()) /
                          (1000 * 60 * 60 * 24)
                      );
                      const nearExpiry = b.status === 'Available' && daysLeft <= 30 && daysLeft > 0;
                      return (
                        <tr key={b.id}>
                          <td className="px-3 py-2.5 font-mono text-mono-sm">{b.batchNumber}</td>
                          <td className="px-3 py-2.5 font-body text-body-sm tabular-nums">
                            <span className={nearExpiry ? 'text-warning' : b.status === 'Expired' ? 'text-light-error' : ''}>
                              {b.expiryDate}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-body text-body-sm">
                            {b.supplierName} · {b.location}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">{b.qtyOnHand} units</td>
                          <td className="px-3 py-2.5">
                            <span
                              role="status"
                              className={
                                b.status === 'Expired' || b.status === 'Blocked'
                                  ? 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                                  : nearExpiry
                                  ? 'inline-flex px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                                  : 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                              }
                            >
                              {nearExpiry ? `${daysLeft}d Expiry` : b.status}
                            </span>
                          </td>
                          {hasPermission('inventory:adjust') && (
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjustModalBatch(b);
                                    setDelta('0');
                                    setReason('');
                                  }}
                                  className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                                >
                                  Stock Count
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleBatchStatus(b)}
                                  className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                                >
                                  {b.status === 'Blocked' ? 'Unblock' : 'Block'}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-headline-md">Immutable Stock Movement Ledger</h2>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Timestamp</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Type</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Source Ref / Batch</th>
                    <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Delta</th>
                    <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center font-body text-body-sm text-light-on-surface-variant">
                        No stock movements logged yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2.5 font-mono text-mono-sm tabular-nums">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 font-body text-body-sm">
                          {m.type}
                          {m.reason && <span className="text-light-on-surface-variant"> · {m.reason}</span>}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-mono-sm">
                          {m.sourceRef} · {m.batchNumber}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span
                            className={`font-mono text-mono-sm tabular-nums ${
                              m.delta > 0 ? 'text-success dark:text-dark-primary' : 'text-light-error dark:text-dark-error'
                            }`}
                          >
                            {m.delta > 0 ? `+${m.delta}` : m.delta}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-body text-body-sm">{m.actorName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {adjustModalBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustSubmit}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4"
          >
            <h3 className="font-title text-title-md">Adjust Stock · Batch {adjustModalBatch.batchNumber}</h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Current on-hand quantity: {adjustModalBatch.qtyOnHand} units. Enter positive or negative delta.
            </p>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm">Quantity Delta (+/-)</label>
              <input
                type="number"
                required
                value={delta}
                onChange={(e) => setDelta(e.target.value)}
                className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-md"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm">Audit Reason (Mandatory)</label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Cycle count reconciliation or damaged strip removal"
                className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setAdjustModalBatch(null)}
                className="px-3 py-1.5 rounded-sm border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Post Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

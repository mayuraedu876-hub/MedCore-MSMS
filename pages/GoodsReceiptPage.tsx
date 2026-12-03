import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { GoodsReceipt, PurchaseOrder } from '../shared/types';

interface GrnRow {
  productId: string;
  productName: string;
  orderedQty: number;
  receivedSoFar: number;
  acceptedQty: number;
  batchNumber: string;
  expiryDate: string;
}

export function GoodsReceiptPage() {
  const { poId } = useParams();
  const { session } = useAuth();
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [rows, setRows] = useState<GrnRow[]>([]);
  const [idempotencyKey] = useState(() => `grn-${poId}-${Date.now()}`);
  const [submitting, setSubmitting] = useState(false);
  const [resultBanner, setResultBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadPo = useCallback(async () => {
    if (!poId) return;
    try {
      const data = await apiRequest<PurchaseOrder>(`/api/purchase-orders/${poId}`);
      setPo(data);
      setRows(
        data.lines.map((l, idx) => ({
          productId: l.productId,
          productName: l.productName,
          orderedQty: l.orderedQty,
          receivedSoFar: l.receivedQty,
          acceptedQty: Math.max(0, l.orderedQty - l.receivedQty),
          batchNumber: `B-${8821 + idx * 140}M`,
          expiryDate: '2028-06-30',
        }))
      );
    } catch (err: any) {
      setResultBanner({ type: 'error', text: err.message || 'Unable to load purchase order.' });
    }
  }, [poId]);

  useEffect(() => {
    loadPo();
  }, [loadPo, session?.store.id]);

  const handleConfirmGrn = async () => {
    if (!po) return;
    setResultBanner(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ grn: GoodsReceipt; deduplicated?: boolean }>('/api/goods-receipts', {
        method: 'POST',
        body: JSON.stringify({
          poId: po.id,
          idempotencyKey,
          lines: rows.map((r) => ({
            productId: r.productId,
            acceptedQty: r.acceptedQty,
            batchNumber: r.batchNumber,
            expiryDate: r.expiryDate,
          })),
        }),
      });
      setResultBanner({
        type: 'success',
        text: `${res.grn.grnNumber} confirmed · ${res.grn.totalUnits} units posted to stock ledger.${
          res.deduplicated ? ' (Duplicate submission prevented)' : ''
        }`,
      });
      await loadPo();
    } catch (err: any) {
      setResultBanner({ type: 'error', text: err.message || 'Could not confirm goods receipt.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title={`Goods Receipt (${po?.poNumber || 'GRN'})`}
      subtitle={
        po
          ? `Against ${po.poNumber} · ${po.supplierName} · Batch & Expiry mandatory`
          : 'Loading purchase order delivery details...'
      }
      headerActions={
        <Link
          to="/purchasing"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
          <span>Purchasing</span>
        </Link>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Product</th>
                  <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Ordered / Received</th>
                  <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Accepted</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Batch Number</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Expiry Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {rows.map((r, idx) => {
                  const remaining = Math.max(0, r.orderedQty - r.receivedSoFar);
                  return (
                    <tr key={r.productId}>
                      <td className="px-3 py-2.5 font-title text-title-sm">{r.productName}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">
                        {r.orderedQty} <span className="text-light-on-surface-variant">({r.receivedSoFar} rcvd)</span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={remaining}
                          disabled={po?.status === 'Received' || remaining === 0}
                          value={r.acceptedQty}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setRows((prev) => prev.map((item, i) => (i === idx ? { ...item, acceptedQty: val } : item)));
                          }}
                          className="w-20 px-2 py-1 rounded-sm border border-light-outline-variant text-right font-mono text-mono-sm bg-transparent"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          disabled={po?.status === 'Received' || remaining === 0}
                          value={r.batchNumber}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, batchNumber: e.target.value } : item))
                            )
                          }
                          className="w-32 px-2 py-1 rounded-sm border border-light-outline-variant font-mono text-mono-sm bg-transparent"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="date"
                          disabled={po?.status === 'Received' || remaining === 0}
                          value={r.expiryDate}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, expiryDate: e.target.value } : item))
                            )
                          }
                          className="px-2 py-1 rounded-sm border border-light-outline-variant font-mono text-mono-sm bg-transparent"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {resultBanner && (
          <div
            role="status"
            className={
              resultBanner.type === 'success'
                ? 'px-4 py-2.5 rounded-sm bg-success-container text-on-success-container font-body text-body-sm'
                : 'px-4 py-2.5 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm'
            }
          >
            {resultBanner.text}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Link
            to="/purchasing"
            className="px-4 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-lg"
          >
            Cancel
          </Link>
          <button
            type="button"
            disabled={submitting || po?.status === 'Received'}
            onClick={handleConfirmGrn}
            className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-60"
          >
            {po?.status === 'Received' ? 'PO Fully Received' : submitting ? 'Posting GRN...' : 'Confirm Goods Receipt'}
          </button>
        </div>
      </div>
    </AppShell>
  );
}

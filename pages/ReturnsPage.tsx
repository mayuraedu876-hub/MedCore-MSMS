import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Sale, SalesReturn } from '../shared/types';

interface ReturnRowState {
  productId: string;
  batchId: string;
  returnQty: number;
  decision: 'Restock' | 'Damaged';
}

export function ReturnsPage() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedSaleId = searchParams.get('saleId');

  const [eligibleSales, setEligibleSales] = useState<Sale[]>([]);
  const [pastReturns, setPastReturns] = useState<SalesReturn[]>([]);
  const [selectedSaleId, setSelectedSaleId] = useState<string>('');
  const [rowInputs, setRowInputs] = useState<Record<string, ReturnRowState>>({});
  const [reason, setReason] = useState('Customer purchased wrong strength; blister pack unopened.');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadReturns = useCallback(async () => {
    try {
      const res = await apiRequest<{ returns: SalesReturn[]; eligibleSales: Sale[] }>('/api/returns');
      setEligibleSales(res.eligibleSales);
      setPastReturns(res.returns);
      setSelectedSaleId((prev) => {
        if (prev && res.eligibleSales.some((s) => s.id === prev)) return prev;
        if (requestedSaleId && res.eligibleSales.some((s) => s.id === requestedSaleId)) return requestedSaleId;
        return res.eligibleSales[0]?.id || '';
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load sales returns.' });
    }
  }, [requestedSaleId]);

  useEffect(() => {
    loadReturns();
  }, [loadReturns, session?.store.id]);

  const activeSale = eligibleSales.find((s) => s.id === selectedSaleId) || null;

  useEffect(() => {
    if (!activeSale) return;
    const init: Record<string, ReturnRowState> = {};
    activeSale.lines.forEach((l, idx) => {
      const key = `${l.productId}:${l.batchId}`;
      const eligible = Math.max(0, l.qty - l.returnedQty);
      init[key] = {
        productId: l.productId,
        batchId: l.batchId,
        returnQty: idx === 0 && eligible > 0 ? 1 : 0,
        decision: 'Restock',
      };
    });
    setRowInputs(init);
  }, [activeSale?.id]);

  const totalRefund = activeSale
    ? activeSale.lines.reduce((sum, l) => {
        const st = rowInputs[`${l.productId}:${l.batchId}`];
        return sum + (st ? st.returnQty * l.unitPrice : 0);
      }, 0)
    : 0;

  const handleSubmitReturn = async () => {
    if (!activeSale) return;
    setBanner(null);
    setSubmitting(true);
    try {
      const lines = Object.values(rowInputs).filter((r) => r.returnQty > 0);
      const res = await apiRequest<{ salesReturn: SalesReturn }>('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          saleId: activeSale.id,
          reason,
          lines,
        }),
      });
      const restockedCount = res.salesReturn.lines
        .filter((l) => l.decision === 'Restock')
        .reduce((s, l) => s + l.returnQty, 0);
      setBanner({
        type: 'success',
        text: `Return ${res.salesReturn.returnNumber} recorded · ${restockedCount} unit(s) restocked to inventory ledger.`,
      });
      await loadReturns();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to process return.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Sales Return & Restock"
      subtitle={
        activeSale
          ? `Linked to original invoice ${activeSale.invoiceNumber} · Stock updates only after restock inspection`
          : 'Select a completed invoice to process return and restock inspection'
      }
      headerActions={
        <Link
          to="/pos"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
          <span>POS</span>
        </Link>
      }
    >
      <div className="flex flex-col gap-6 max-w-5xl">
        {/* Invoice Lookup Selector */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="return-invoice-select" className="font-label text-label-sm text-light-on-surface-variant">
              Original Completed Invoice
            </label>
            <select
              id="return-invoice-select"
              value={selectedSaleId}
              onChange={(e) => {
                setSelectedSaleId(e.target.value);
                setBanner(null);
              }}
              className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-mono-sm"
            >
              {eligibleSales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.invoiceNumber} · ${s.totalAmount.toFixed(2)} ({s.paymentMethod})
                </option>
              ))}
            </select>
          </div>
          {activeSale && (
            <div className="flex items-center gap-4">
              <div className="flex flex-col items-end">
                <span className="font-mono text-mono-md">{activeSale.invoiceNumber}</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Completed {new Date(activeSale.completedAt || activeSale.createdAt).toLocaleDateString()} · Paid $
                  {activeSale.totalAmount.toFixed(2)} via {activeSale.paymentMethod}
                </span>
              </div>
              <span
                role="status"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm"
              >
                Eligible for Return
              </span>
            </div>
          )}
        </section>

        {activeSale && (
          <>
            <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Item / Batch</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Eligible Qty</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Return Qty</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Inspection Decision</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {activeSale.lines.map((l) => {
                    const key = `${l.productId}:${l.batchId}`;
                    const eligible = Math.max(0, l.qty - l.returnedQty);
                    const state = rowInputs[key] || {
                      productId: l.productId,
                      batchId: l.batchId,
                      returnQty: 0,
                      decision: 'Restock' as const,
                    };
                    return (
                      <tr key={key}>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-col">
                            <span className="font-title text-title-sm">{l.productName}</span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant">{l.batchNumber}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">
                          {eligible} <span className="text-light-on-surface-variant">/ {l.qty}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            max={eligible}
                            value={state.returnQty}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(eligible, Number(e.target.value) || 0));
                              setRowInputs((prev) => ({
                                ...prev,
                                [key]: { ...state, returnQty: val },
                              }));
                            }}
                            className="w-16 px-2 py-1 rounded-sm border border-light-outline-variant text-right font-mono text-mono-sm tabular-nums bg-transparent"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={state.decision}
                            onChange={(e) =>
                              setRowInputs((prev) => ({
                                ...prev,
                                [key]: { ...state, decision: e.target.value as 'Restock' | 'Damaged' },
                              }))
                            }
                            className="px-2.5 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-sm"
                          >
                            <option value="Restock">Sealed · Restock to {l.batchNumber}</option>
                            <option value="Damaged">Damaged · Do Not Restock</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">
                          ${(state.returnQty * l.unitPrice).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="return-reason" className="font-label text-label-sm">
                  Return Reason (Required for Audit)
                </label>
                <input
                  id="return-reason"
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                <span className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                  Refund Outcome: {activeSale.paymentMethod} Reversal · ${totalRefund.toFixed(2)}
                </span>
                <button
                  type="button"
                  disabled={submitting || totalRefund <= 0}
                  onClick={handleSubmitReturn}
                  className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-60"
                >
                  {submitting ? 'Recording Return...' : 'Confirm Linked Return'}
                </button>
              </div>

              {banner && (
                <div
                  role="status"
                  className={
                    banner.type === 'success'
                      ? 'px-3 py-2 rounded-sm bg-success-container text-on-success-container font-body text-body-sm'
                      : 'px-3 py-2 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm'
                  }
                >
                  {banner.text}
                </div>
              )}
            </section>
          </>
        )}

        {pastReturns.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-headline-md">Recorded Returns</h2>
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">Return Ref</th>
                    <th className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">Original Invoice</th>
                    <th className="px-3 py-2 font-label text-label-sm text-light-on-surface-variant">Reason</th>
                    <th className="px-3 py-2 text-right font-label text-label-sm text-light-on-surface-variant">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {pastReturns.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono text-mono-sm">{r.returnNumber}</td>
                      <td className="px-3 py-2 font-mono text-mono-sm">{r.invoiceNumber}</td>
                      <td className="px-3 py-2 font-body text-body-sm">{r.reason}</td>
                      <td className="px-3 py-2 text-right font-mono text-mono-md tabular-nums">${r.totalRefund.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

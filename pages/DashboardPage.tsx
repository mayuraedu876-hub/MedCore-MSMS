import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { DashboardException, DashboardOverview } from '../shared/types';

export function DashboardPage() {
  const { session, setPendingRxCount, hasPermission } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardOverview | null>(null);
  const [filter, setFilter] = useState<'all' | 'expiry' | 'low-stock'>('all');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DashboardOverview>('/api/dashboard');
      setData(res);
      setPendingRxCount(res.pendingRxCount);
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load dashboard.' });
    } finally {
      setLoading(false);
    }
  }, [setPendingRxCount]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, session?.store.id]);

  const handleExceptionAction = async (ex: DashboardException) => {
    setBanner(null);
    if (ex.actionType === 'Inspect' || ex.actionType === 'Return') {
      navigate(`/inventory/${ex.productId}`);
      return;
    }
    if (ex.actionType === 'Create PO') {
      navigate(`/purchasing?createFor=${ex.productId}`);
      return;
    }
    if (ex.actionType === 'Quarantine' && ex.batchId) {
      setBusyId(ex.id);
      try {
        await apiRequest(`/api/batches/${ex.batchId}/status`, {
          method: 'POST',
          body: JSON.stringify({
            status: 'Blocked',
            reason: 'Quarantined from Operational Overview due to expiry',
          }),
        });
        setBanner({ type: 'success', text: `Batch ${ex.batchNumber} quarantined and blocked from POS sale.` });
        await loadDashboard();
      } catch (err: any) {
        setBanner({ type: 'error', text: err.message || 'Failed to quarantine batch.' });
      } finally {
        setBusyId(null);
      }
    }
  };

  const handleApprovePo = async (poId: string, poNumber: string) => {
    setBanner(null);
    setBusyId(poId);
    try {
      await apiRequest(`/api/purchase-orders/${poId}/approve`, { method: 'POST' });
      setBanner({ type: 'success', text: `${poNumber} approved for supplier dispatch & goods receipt.` });
      await loadDashboard();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to approve purchase order.' });
    } finally {
      setBusyId(null);
    }
  };

  const filteredExceptions = (data?.exceptions || []).filter(
    (ex) => filter === 'all' || ex.category === filter
  );
  const expiryCount = (data?.exceptions || []).filter((e) => e.category === 'expiry').length;
  const lowStockCount = (data?.exceptions || []).filter((e) => e.category === 'low-stock').length;

  return (
    <AppShell
      title="Operational Overview"
      subtitle={`Wednesday, 02 Dec 2026 · ${session?.store.name} (${session?.store.code}) · All counters online`}
      headerActions={
        <>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
              calendar_today
            </span>
            <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              Today · 02 Dec
            </span>
          </div>
          {hasPermission('pos:operate') && (
            <Link
              to="/pos"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">point_of_sale</span>
              <span className="font-label text-label-lg">New POS Bill</span>
            </Link>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {banner && (
          <div
            role="status"
            className={`px-4 py-2.5 rounded-sm flex items-center justify-between gap-2 ${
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

        {/* 4-Metric KPI Strip */}
        <section aria-label="Key store metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col justify-between gap-2">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Reconciled Sales</h2>
              <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">payments</span>
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {loading ? '—' : `$${(data?.reconciledSalesTotal ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </p>
              <span className="font-label text-label-sm text-success dark:text-dark-primary tabular-nums">+12.4%</span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {data?.reconciledSalesCount ?? 0} completed bills · 0 duplicates
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col justify-between gap-2">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Pending Rx Reviews</h2>
              <span className="material-symbols-outlined text-[18px] text-warning dark:text-dark-secondary" aria-hidden="true">prescriptions</span>
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {loading ? '—' : `${data?.pendingRxCount ?? 0} bills`}
              </p>
              <span className="font-label text-label-sm text-warning dark:text-dark-secondary">
                {(data?.pendingRxCount ?? 0) > 0 ? 'Queue open' : 'All clear'}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Pharmacist approval required
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col justify-between gap-2">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Near-Expiry Exposure</h2>
              <span className="material-symbols-outlined text-[18px] text-light-error dark:text-dark-error" aria-hidden="true">event_busy</span>
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {loading ? '—' : `${data?.nearExpiryLotsCount ?? 0} lots`}
              </p>
              <span className="font-label text-label-sm text-light-error dark:text-dark-error tabular-nums">
                ${(data?.nearExpiryExposureValue ?? 0).toFixed(2)}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {data?.expiredBlockedCount ?? 0} expired · {Math.max(0, (data?.nearExpiryLotsCount ?? 0) - (data?.expiredBlockedCount ?? 0))} within {session?.store.expiryWarningDays ?? 30}d
            </p>
          </article>

          <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col justify-between gap-2">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Low-Stock Alerts</h2>
              <span className="material-symbols-outlined text-[18px] text-warning dark:text-dark-secondary" aria-hidden="true">production_quantity_limits</span>
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {loading ? '—' : `${data?.lowStockSkusCount ?? 0} SKUs`}
              </p>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {data?.draftPoCount ?? 0} POs active
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              At or below reorder threshold
            </p>
          </article>
        </section>

        {/* Split Main Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Expiry & Low-Stock Exceptions */}
          <section className="xl:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Expiry &amp; Low-Stock Exceptions
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  FEFO-prioritized batches and SKUs requiring immediate action
                </p>
              </div>

              {/* Filter Tabs */}
              <div
                role="tablist"
                aria-label="Exception filters"
                className="inline-flex items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
              >
                {([
                  { key: 'all', label: `All (${data?.exceptions.length ?? 0})` },
                  { key: 'expiry', label: `Expiry (${expiryCount})` },
                  { key: 'low-stock', label: `Low Stock (${lowStockCount})` },
                ] as const).map((tab) => {
                  const selected = filter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setFilter(tab.key)}
                      className={
                        selected
                          ? 'px-3 py-1 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap'
                          : 'px-3 py-1 rounded-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface font-label text-label-sm whitespace-nowrap'
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Medicine</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Batch / Expiry</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">On Hand</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Status</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {filteredExceptions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {loading ? 'Loading store exceptions...' : 'No active expiry or low-stock exceptions in this filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredExceptions.map((ex) => (
                        <tr key={ex.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors">
                          <td className="px-3 py-2.5">
                            <div className="flex flex-col">
                              <Link
                                to={`/inventory/${ex.productId}`}
                                className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface hover:underline"
                              >
                                {ex.productName}
                              </Link>
                              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {ex.sku}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-col">
                              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                                {ex.batchNumber}
                              </span>
                              <span
                                className={`font-body text-body-sm tabular-nums ${
                                  ex.severity === 'error'
                                    ? 'text-light-error dark:text-dark-error'
                                    : ex.category === 'expiry'
                                    ? 'text-warning dark:text-dark-secondary'
                                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                }`}
                              >
                                {ex.expiryDate || 'Reorder needed'}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <span
                              className={`font-mono text-mono-sm tabular-nums ${
                                ex.category === 'low-stock'
                                  ? 'text-light-error dark:text-dark-error'
                                  : 'text-light-on-surface dark:text-dark-on-surface'
                              }`}
                            >
                              {ex.onHandLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              role="status"
                              className={
                                ex.severity === 'error'
                                  ? 'inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm whitespace-nowrap'
                                  : 'inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap'
                              }
                            >
                              {ex.statusLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busyId === ex.id}
                              onClick={() => handleExceptionAction(ex)}
                              className={
                                ex.actionType === 'Create PO'
                                  ? 'px-2.5 py-1 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-sm whitespace-nowrap'
                                  : 'px-2.5 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap'
                              }
                            >
                              {busyId === ex.id ? 'Working...' : ex.actionType}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Right Column: Recent POS Bills & Pending Purchase Approval */}
          <aside className="xl:col-span-4 flex flex-col gap-5">
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Recent POS Bills</h2>
                <Link to="/pos?tab=history" className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline">
                  View all
                </Link>
              </div>

              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {(data?.recentBills || []).slice(0, 4).map((bill) => (
                  <div key={bill.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {bill.invoiceNumber}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {new Date(bill.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {bill.paymentMethod} ·{' '}
                        {bill.rxStatus === 'Approved' ? 'Rx Verified' : bill.rxStatus === 'Pending' ? 'Rx Pending' : 'OTC'}
                      </span>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        ${bill.totalAmount.toFixed(2)}
                      </span>
                      <span
                        role="status"
                        className={
                          bill.status === 'Completed'
                            ? 'inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                            : 'inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                        }
                      >
                        {bill.status === 'Completed' ? 'Reconciled' : 'Rx Queue'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {data?.pendingApprovalPo ? (
              <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col justify-between gap-3">
                <header className="flex flex-col gap-0.5">
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Pending Purchase Approval
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {data.pendingApprovalPo.poNumber} · {data.pendingApprovalPo.supplierName}
                  </p>
                </header>
                <div className="flex items-center justify-between">
                  <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {data.pendingApprovalPo.lines.length} line items
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    ${data.pendingApprovalPo.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <footer className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <Link
                    to={`/goods-receipt/${data.pendingApprovalPo.id}`}
                    className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap"
                  >
                    View Lines
                  </Link>
                  {hasPermission('purchasing:approve') && (
                    <button
                      type="button"
                      disabled={busyId === data.pendingApprovalPo.id}
                      onClick={() => handleApprovePo(data.pendingApprovalPo!.id, data.pendingApprovalPo!.poNumber)}
                      className="px-3 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:bg-light-primary-container whitespace-nowrap"
                    >
                      {busyId === data.pendingApprovalPo.id ? 'Approving...' : 'Approve PO'}
                    </button>
                  )}
                </footer>
              </article>
            ) : (
              <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col gap-2">
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Procurement Queue Clear
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No purchase orders awaiting approval right now.
                </p>
                <Link
                  to="/purchasing"
                  className="self-start mt-1 px-3 py-1.5 rounded-sm border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                >
                  Open Purchasing
                </Link>
              </article>
            )}
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

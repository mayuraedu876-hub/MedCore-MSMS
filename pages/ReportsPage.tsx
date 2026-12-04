import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Batch, GoodsReceipt, SalesReturn } from '../shared/types';

interface ReportBatchRow extends Batch {
  productName: string;
  sku: string;
  stockValue: number;
}

interface DailyReportRow {
  date: string;
  bills: number;
  cash: number;
  cardUpi: number;
  netTotal: number;
}

interface ReportsResponse {
  summary: {
    grossSales: number;
    totalPurchases: number;
    totalReturns: number;
    billCount: number;
  };
  dailyRows: DailyReportRow[];
  batches: ReportBatchRow[];
  returns: SalesReturn[];
  grns: GoodsReceipt[];
}

type ReportTab = 'sales' | 'batches' | 'grns' | 'returns';

function csvEscape(val: string | number | undefined | null): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function ReportsPage() {
  const { session, hasPermission } = useAuth();
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportMsg, setExportMsg] = useState('');

  const [tab, setTab] = useState<ReportTab>('sales');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ start?: string; end?: string }>({});

  const loadReports = useCallback(async (start?: string, end?: string) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (start) params.set('startDate', start);
      if (end) params.set('endDate', end);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest<ReportsResponse>(`/api/reports${qs}`);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports(appliedRange.start, appliedRange.end);
  }, [loadReports, appliedRange, session?.store.id]);

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setExportMsg('');
    if (startDate && endDate && startDate > endDate) {
      setError('Start date cannot be after end date.');
      return;
    }
    setAppliedRange({ start: startDate || undefined, end: endDate || undefined });
  };

  const handleClearFilter = () => {
    setStartDate('');
    setEndDate('');
    setExportMsg('');
    setAppliedRange({});
  };

  const handleExportCsv = async () => {
    if (!data || !hasPermission('reports:export')) return;
    setError('');
    setExportMsg('');

    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];
    let reportType = 'Sales Summary';

    if (tab === 'sales') {
      reportType = 'Sales Summary';
      headers = ['Date', 'Bills', 'Cash', 'Card / UPI', 'Net Total'];
      rows = data.dailyRows.map((r) => [
        r.date,
        r.bills,
        r.cash.toFixed(2),
        r.cardUpi.toFixed(2),
        r.netTotal.toFixed(2),
      ]);
    } else if (tab === 'batches') {
      reportType = 'Batch & Expiry Register';
      headers = ['SKU', 'Medicine', 'Batch No', 'Expiry Date', 'Location', 'Qty On Hand', 'Status', 'Stock Value'];
      rows = data.batches.map((b) => [
        b.sku,
        b.productName,
        b.batchNumber,
        b.expiryDate,
        b.location,
        b.qtyOnHand,
        b.status,
        b.stockValue.toFixed(2),
      ]);
    } else if (tab === 'grns') {
      reportType = 'Purchases & GRN';
      headers = ['GRN Ref', 'PO Ref', 'Supplier', 'Units', 'Total Cost', 'Confirmed By', 'Confirmed At'];
      rows = data.grns.map((g) => [
        g.grnNumber,
        g.poNumber,
        g.supplierName,
        g.totalUnits,
        g.totalCost.toFixed(2),
        g.confirmedBy,
        g.confirmedAt.slice(0, 10),
      ]);
    } else {
      reportType = 'Returns & Refunds';
      headers = ['Return Ref', 'Original Invoice', 'Reason', 'Refund Method', 'Total Refund', 'Processed By', 'Date'];
      rows = data.returns.map((r) => [
        r.returnNumber,
        r.invoiceNumber,
        r.reason,
        r.refundMethod,
        r.totalRefund.toFixed(2),
        r.processedBy,
        r.createdAt.slice(0, 10),
      ]);
    }

    const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const rangeLabel =
      appliedRange.start || appliedRange.end
        ? `${appliedRange.start || 'start'}_to_${appliedRange.end || 'end'}`
        : 'all_dates';
    link.href = url;
    link.download = `medcore_${tab}_${session?.store.code || 'store'}_${rangeLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    try {
      await apiRequest('/api/reports/export', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          dateRange:
            appliedRange.start || appliedRange.end
              ? `${appliedRange.start || '...'} to ${appliedRange.end || '...'}`
              : 'All Dates',
        }),
      });
      setExportMsg(`Export logged to audit trail · ${reportType} (${rows.length} rows) downloaded.`);
    } catch (err: any) {
      setError(err.message || 'CSV downloaded, but audit log failed.');
    }
  };

  return (
    <AppShell
      title="Operational & Financial Reports"
      subtitle={`Reconciled sales, purchases, returns, and batch expiry registers · ${session?.store.name}`}
      headerActions={
        hasPermission('reports:export') ? (
          <button
            type="button"
            disabled={loading || !data}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            <span>Export Report CSV</span>
          </button>
        ) : null
      }
    >
      <div className="flex flex-col gap-6">
        {/* 3-Card Summary Strip */}
        <section aria-label="Period summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Period Gross Sales
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1">
              {loading ? '—' : `$${(data?.summary.grossSales ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {data?.summary.billCount ?? 0} completed bills
            </span>
          </div>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Period Purchases (GRN)
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1">
              {loading ? '—' : `$${(data?.summary.totalPurchases ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {data?.grns.length ?? 0} confirmed receipts
            </span>
          </div>
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Returns &amp; Refunds
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1">
              {loading ? '—' : `$${(data?.summary.totalReturns ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </p>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {data?.returns.length ?? 0} linked returns
            </span>
          </div>
        </section>

        {exportMsg && (
          <div role="status" className="px-4 py-2.5 rounded-sm bg-success-container text-on-success-container font-body text-body-sm flex items-center justify-between">
            <span>{exportMsg}</span>
            <button type="button" onClick={() => setExportMsg('')} className="font-label text-label-sm underline">
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="px-4 py-2.5 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        {/* Filter Bar + Report Tabs */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div
            role="tablist"
            aria-label="Report registers"
            className="inline-flex items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1 overflow-x-auto"
          >
            {([
              { id: 'sales', label: 'Sales Summary' },
              { id: 'batches', label: 'Batch & Expiry Register' },
              { id: 'grns', label: 'Purchases & GRN' },
              { id: 'returns', label: 'Returns' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={
                  tab === item.id
                    ? 'px-3 py-1.5 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap'
                    : 'px-3 py-1.5 rounded-xs text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm whitespace-nowrap'
                }
              >
                {item.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleApplyFilter} className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="report-start" className="font-label text-label-sm text-light-on-surface-variant">
                From
              </label>
              <input
                id="report-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-mono text-mono-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="report-end" className="font-label text-label-sm text-light-on-surface-variant">
                To
              </label>
              <input
                id="report-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-mono text-mono-sm"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low hover:bg-light-surface-container-low font-label text-label-sm"
            >
              Apply Filter
            </button>
            {(appliedRange.start || appliedRange.end) && (
              <button
                type="button"
                onClick={handleClearFilter}
                className="px-3 py-1.5 rounded-sm font-label text-label-sm text-light-on-surface-variant hover:underline"
              >
                Reset
              </button>
            )}
          </form>
        </div>

        {/* Register Tables */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
          <div className="overflow-x-auto">
            {tab === 'sales' && (
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Date</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Bills</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Cash</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Card / UPI</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Net Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        Loading reconciled sales register...
                      </td>
                    </tr>
                  ) : !data || data.dailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        No completed sales exist for the selected date range.
                      </td>
                    </tr>
                  ) : (
                    data.dailyRows.map((row) => (
                      <tr key={row.date} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                        <td className="px-3 py-2.5 font-mono text-mono-sm tabular-nums">{row.date}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">{row.bills}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">${row.cash.toFixed(2)}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">${row.cardUpi.toFixed(2)}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">${row.netTotal.toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === 'batches' && (
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Medicine</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Batch</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Expiry</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Qty</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Cost Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {!data || data.batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        No inventory batches recorded in this branch.
                      </td>
                    </tr>
                  ) : (
                    data.batches.map((b) => (
                      <tr key={b.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                        <td className="px-3 py-2.5">
                          <div className="flex flex-col">
                            <span className="font-title text-title-sm">{b.productName}</span>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant">{b.sku}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-mono-sm">{b.batchNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-mono-sm tabular-nums">{b.expiryDate}</td>
                        <td className="px-3 py-2.5">
                          <span
                            role="status"
                            className={
                              b.status === 'Available'
                                ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                                : b.status === 'Expired' || b.status === 'Blocked'
                                ? 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                                : 'inline-flex px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                            }
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">{b.qtyOnHand}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">${b.stockValue.toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === 'grns' && (
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">GRN Ref</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">PO Ref</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Supplier</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Units</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Total Cost</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Confirmed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {!data || data.grns.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        No goods receipts exist for the selected period.
                      </td>
                    </tr>
                  ) : (
                    data.grns.map((g) => (
                      <tr key={g.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                        <td className="px-3 py-2.5 font-mono text-mono-sm">{g.grnNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-mono-sm">{g.poNumber}</td>
                        <td className="px-3 py-2.5 font-title text-title-sm">{g.supplierName}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">{g.totalUnits}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">${g.totalCost.toFixed(2)}</td>
                        <td className="px-3 py-2.5 font-body text-body-sm text-light-on-surface-variant">
                          {g.confirmedAt.slice(0, 10)} · {g.confirmedBy}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === 'returns' && (
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Return Ref</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Invoice</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Reason</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Method</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {!data || data.returns.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        No sales returns recorded in the selected date range.
                      </td>
                    </tr>
                  ) : (
                    data.returns.map((r) => (
                      <tr key={r.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                        <td className="px-3 py-2.5 font-mono text-mono-sm">{r.returnNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-mono-sm">{r.invoiceNumber}</td>
                        <td className="px-3 py-2.5 font-body text-body-sm">{r.reason}</td>
                        <td className="px-3 py-2.5 font-body text-body-sm">{r.refundMethod}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">${r.totalRefund.toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

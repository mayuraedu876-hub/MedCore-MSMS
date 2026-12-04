import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Batch, PaymentMethod, Product, Sale } from '../shared/types';

type ProductWithStock = Product & {
  totalStock: number;
  batchCount: number;
  earliestExpiry?: string;
  isLowStock: boolean;
};

interface CartLine {
  product: ProductWithStock;
  eligibleBatches: Batch[];
  batchId: string;
  batchLabel: string;
  qty: number;
}

function generateTxnKey() {
  return `TXN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function PosPage() {
  const { session, hasPermission, refreshPendingRxCount } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'history' ? 'history' : 'counter';

  const [products, setProducts] = useState<ProductWithStock[]>([]);
  const [salesHistory, setSalesHistory] = useState<Sale[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountPct, setDiscountPct] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paymentRef, setPaymentRef] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateTxnKey());

  // Rx attachment state
  const [rxModalOpen, setRxModalOpen] = useState(false);
  const [prescriberName, setPrescriberName] = useState('');
  const [prescriberReg, setPrescriberReg] = useState('');
  const [patientRef, setPatientRef] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [approveInline, setApproveInline] = useState(false);
  const [rxReviewNote, setRxReviewNote] = useState('');

  // Status & Receipt modal
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [committedSale, setCommittedSale] = useState<{ sale: Sale; deduplicated?: boolean } | null>(null);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);

  const loadPosData = useCallback(async () => {
    try {
      const [prodRes, salesRes] = await Promise.all([
        apiRequest<{ products: ProductWithStock[] }>('/api/products'),
        apiRequest<{ sales: Sale[] }>('/api/sales'),
      ]);
      setProducts(prodRes.products.filter((p) => p.active));
      setSalesHistory(salesRes.sales);
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load POS catalogue.');
    }
  }, []);

  useEffect(() => {
    loadPosData();
  }, [loadPosData, session?.store.id]);

  // Seed initial demo basket matching Stitch Point of Sale screen on first load
  useEffect(() => {
    if (products.length > 0 && cart.length === 0 && !committedSale) {
      const amx = products.find((p) => p.sku === 'SKU-AMX-500');
      const pcm = products.find((p) => p.sku === 'SKU-PCM-500');
      const seedCart = async () => {
        const lines: CartLine[] = [];
        if (amx && amx.totalStock >= 2) {
          const bRes = await apiRequest<{ batches: Batch[] }>(`/api/products/${amx.id}/eligible-batches`);
          if (bRes.batches[0]) {
            lines.push({
              product: amx,
              eligibleBatches: bRes.batches,
              batchId: bRes.batches[0].id,
              batchLabel: `${bRes.batches[0].batchNumber} · ${bRes.batches[0].expiryDate}`,
              qty: 2,
            });
          }
        }
        if (pcm && pcm.totalStock >= 3) {
          const bRes = await apiRequest<{ batches: Batch[] }>(`/api/products/${pcm.id}/eligible-batches`);
          if (bRes.batches[0]) {
            lines.push({
              product: pcm,
              eligibleBatches: bRes.batches,
              batchId: bRes.batches[0].id,
              batchLabel: `${bRes.batches[0].batchNumber} · ${bRes.batches[0].expiryDate}`,
              qty: 3,
            });
          }
        }
        if (lines.length > 0) setCart(lines);
      };
      seedCart();
    }
  }, [products, cart.length, committedSale]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.genericName.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, searchQuery]);

  const addProductToCart = async (product: ProductWithStock) => {
    setErrorMsg('');
    setCommittedSale(null);
    if (product.totalStock <= 0) {
      setErrorMsg(`${product.name} has no eligible non-expired stock available.`);
      return;
    }
    try {
      const res = await apiRequest<{ batches: Batch[] }>(`/api/products/${product.id}/eligible-batches`);
      if (res.batches.length === 0) {
        setErrorMsg(`No eligible non-expired batches available for ${product.name}.`);
        return;
      }
      const fefoBatch = res.batches[0];
      setCart((prev) => {
        const existingIdx = prev.findIndex((c) => c.product.id === product.id && c.batchId === fefoBatch.id);
        if (existingIdx >= 0) {
          const current = prev[existingIdx];
          if (current.qty + 1 > fefoBatch.qtyOnHand) {
            setErrorMsg(`Only ${fefoBatch.qtyOnHand} units available in batch ${fefoBatch.batchNumber}.`);
            return prev;
          }
          return prev.map((c, idx) => (idx === existingIdx ? { ...c, qty: c.qty + 1 } : c));
        }
        return [
          ...prev,
          {
            product,
            eligibleBatches: res.batches,
            batchId: fefoBatch.id,
            batchLabel: `${fefoBatch.batchNumber} · ${fefoBatch.expiryDate}`,
            qty: 1,
          },
        ];
      });
      setSearchQuery('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not allocate batch.');
    }
  };

  const updateCartQty = (idx: number, nextQty: number) => {
    setErrorMsg('');
    setCart((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const activeBatch = line.eligibleBatches.find((b) => b.id === line.batchId);
        const maxQty = activeBatch?.qtyOnHand ?? line.product.totalStock;
        const clamped = Math.max(1, Math.min(maxQty, nextQty));
        if (nextQty > maxQty) {
          setErrorMsg(`Maximum ${maxQty} available on batch ${activeBatch?.batchNumber}.`);
        }
        return { ...line, qty: clamped };
      })
    );
  };

  const changeCartBatch = (idx: number, batchId: string) => {
    setCart((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const chosen = line.eligibleBatches.find((b) => b.id === batchId);
        if (!chosen) return line;
        return {
          ...line,
          batchId: chosen.id,
          batchLabel: `${chosen.batchNumber} · ${chosen.expiryDate}`,
          qty: Math.min(line.qty, chosen.qtyOnHand),
        };
      })
    );
  };

  const removeCartLine = (idx: number) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  };

  const subtotal = useMemo(
    () => Number(cart.reduce((sum, l) => sum + l.product.sellingPrice * l.qty, 0).toFixed(2)),
    [cart]
  );
  const discountAmount = Number(((subtotal * discountPct) / 100).toFixed(2));
  const taxRate = (session?.store.taxRatePct ?? 5) / 100;
  const taxAmount = Number(((subtotal - discountAmount) * taxRate).toFixed(2));
  const totalPayable = Number((subtotal - discountAmount + taxAmount).toFixed(2));
  const hasRxItems = cart.some((l) => l.product.rxRequired);
  const rxAttached = Boolean(prescriberName.trim());

  const submitSale = async (holdAsDraft = false) => {
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg('Add at least one medicine to complete the bill.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ sale: Sale; deduplicated?: boolean }>('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey,
          lines: cart.map((l) => ({ productId: l.product.id, batchId: l.batchId, qty: l.qty })),
          discountPct,
          paymentMethod,
          paymentRef,
          holdAsDraft,
          prescription: hasRxItems && prescriberName.trim()
            ? {
                prescriberName: prescriberName.trim(),
                prescriberReg: prescriberReg.trim(),
                patientRef: patientRef.trim(),
                attachmentName: attachmentName.trim() || 'rx_counter_scan.pdf',
                approveInline,
                reviewNote: rxReviewNote.trim(),
              }
            : undefined,
        }),
      });
      setCommittedSale(res);
      if (res.sale.status === 'Completed') {
        setReceiptSale(res.sale);
      }
      await Promise.all([loadPosData(), refreshPendingRxCount()]);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to complete sale.');
    } finally {
      setSubmitting(false);
    }
  };

  const startNewBill = () => {
    setCart([]);
    setDiscountPct(0);
    setPaymentRef('');
    setPrescriberName('');
    setPrescriberReg('');
    setPatientRef('');
    setAttachmentName('');
    setApproveInline(false);
    setRxReviewNote('');
    setCommittedSale(null);
    setReceiptSale(null);
    setErrorMsg('');
    setIdempotencyKey(generateTxnKey());
  };

  const quickAddSkus = [
    { sku: 'SKU-PCM-500', label: 'Paracetamol 500mg ($4.50)' },
    { sku: 'SKU-AMX-500', label: 'Amoxicillin 500mg ($18.00 · Rx)' },
    { sku: 'SKU-CET-010', label: 'Cetirizine 10mg ($6.20)' },
  ];

  return (
    <AppShell
      title="Point of Sale"
      subtitle={`Counter #01 · Idempotency Key: ${idempotencyKey} · FEFO Batch Allocation Active`}
      headerActions={
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            className="inline-flex items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'counter'}
              onClick={() => setSearchParams({})}
              className={
                activeTab === 'counter'
                  ? 'px-3 py-1 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant font-label text-label-sm'
                  : 'px-3 py-1 rounded-xs text-light-on-surface-variant font-label text-label-sm'
              }
            >
              Counter Bill
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setSearchParams({ tab: 'history' })}
              className={
                activeTab === 'history'
                  ? 'px-3 py-1 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant font-label text-label-sm'
                  : 'px-3 py-1 rounded-xs text-light-on-surface-variant font-label text-label-sm'
              }
            >
              Bills ({salesHistory.length})
            </button>
          </div>
          <Link
            to="/returns"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">assignment_return</span>
            <span>Process Return</span>
          </Link>
        </div>
      }
    >
      {activeTab === 'history' ? (
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Invoice</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Timestamp</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Cashier / Method</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                  <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Total</th>
                  <th className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {salesHistory.map((s) => (
                  <tr key={s.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                    <td className="px-3 py-2.5 font-mono text-mono-sm">{s.invoiceNumber}</td>
                    <td className="px-3 py-2.5 font-mono text-mono-sm tabular-nums">
                      {new Date(s.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 font-body text-body-sm">
                      {s.cashierName} · {s.paymentMethod}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        role="status"
                        className={
                          s.status === 'Completed'
                            ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                            : s.status === 'Pending Rx'
                            ? 'inline-flex px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                            : 'inline-flex px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm'
                        }
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">
                      ${s.totalAmount.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReceiptSale(s)}
                          className="px-2.5 py-1 rounded-sm border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-low"
                        >
                          Receipt
                        </button>
                        {s.status === 'Completed' && (
                          <Link
                            to={`/returns?saleId=${s.id}`}
                            className="px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
                          >
                            Return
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
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Search & Bill Lines */}
          <section className="xl:col-span-8 flex flex-col gap-4">
            {/* Barcode / Medicine Search */}
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-0">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  >
                    qr_code_scanner
                  </span>
                  <input
                    id="pos-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchMatches.length > 0) {
                        e.preventDefault();
                        addProductToCart(searchMatches[0]);
                      }
                    }}
                    placeholder="Scan barcode or search medicine name, generic, or SKU..."
                    className="w-full pl-9 pr-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                  {searchQuery.trim() && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded shadow-md divide-y divide-light-outline-variant">
                      {searchMatches.length === 0 ? (
                        <div className="px-3 py-2.5 font-body text-body-sm text-light-on-surface-variant">
                          No active products match "{searchQuery}".
                        </div>
                      ) : (
                        searchMatches.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => addProductToCart(p)}
                            className="w-full px-3 py-2 text-left flex items-center justify-between gap-3 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
                          >
                            <div className="flex flex-col">
                              <span className="font-title text-title-sm">
                                {p.name} {p.rxRequired && <span className="text-warning font-label text-label-sm">· Rx</span>}
                              </span>
                              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                {p.sku} · {p.genericName} · Stock: {p.totalStock}
                              </span>
                            </div>
                            <span className="font-mono text-mono-md tabular-nums">${p.sellingPrice.toFixed(2)}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const met = products.find((p) => p.sku === 'SKU-MET-850');
                    if (met) addProductToCart(met);
                  }}
                  className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap"
                >
                  Add Metformin
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">Quick add:</span>
                {quickAddSkus.map((qa) => {
                  const prod = products.find((p) => p.sku === qa.sku);
                  return (
                    <button
                      key={qa.sku}
                      type="button"
                      disabled={!prod}
                      onClick={() => prod && addProductToCart(prod)}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
                    >
                      {qa.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="px-4 py-2.5 rounded-sm bg-light-error-container text-light-on-error-container flex items-center justify-between">
                <span className="font-body text-body-sm">{errorMsg}</span>
                <button type="button" onClick={() => setErrorMsg('')} className="font-label text-label-sm underline">
                  Dismiss
                </button>
              </div>
            )}

            {/* Active Bill Lines Table */}
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Item</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Batch (FEFO)</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Qty</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Unit Price</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Line Total</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {cart.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                          Bill basket is empty. Scan a barcode or select a medicine above to start billing.
                        </td>
                      </tr>
                    ) : (
                      cart.map((line, idx) => (
                        <tr key={`${line.product.id}-${line.batchId}`} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                                {line.product.name}
                              </span>
                              {line.product.rxRequired && (
                                <span
                                  role="status"
                                  className="inline-flex items-center px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm whitespace-nowrap"
                                >
                                  Rx Required
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {line.eligibleBatches.length > 1 ? (
                              <select
                                value={line.batchId}
                                onChange={(e) => changeCartBatch(idx, e.target.value)}
                                className="px-2 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-mono text-mono-sm"
                              >
                                {line.eligibleBatches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.batchNumber} · {b.expiryDate} ({b.qtyOnHand})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-mono text-mono-sm text-light-on-surface-variant">{line.batchLabel}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center border border-light-outline-variant rounded-sm">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateCartQty(idx, line.qty - 1)}
                                className="px-2 py-0.5 font-mono text-mono-sm hover:bg-light-surface-container-low"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={1}
                                value={line.qty}
                                onChange={(e) => updateCartQty(idx, Number(e.target.value) || 1)}
                                className="w-12 py-0.5 text-center font-mono text-mono-sm tabular-nums bg-transparent focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateCartQty(idx, line.qty + 1)}
                                className="px-2 py-0.5 font-mono text-mono-sm hover:bg-light-surface-container-low"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-mono-sm tabular-nums">
                            ${line.product.sellingPrice.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-mono-md tabular-nums">
                            ${(line.product.sellingPrice * line.qty).toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              aria-label={`Remove ${line.product.name}`}
                              onClick={() => removeCartLine(idx)}
                              className="text-light-on-surface-variant hover:text-light-error"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Prescription Attachment Gate */}
            {hasRxItems && (
              <div
                className={
                  rxAttached
                    ? 'bg-success-container text-on-success-container rounded p-4 flex flex-wrap items-center justify-between gap-3'
                    : 'bg-warning-container text-on-warning-container rounded p-4 flex flex-wrap items-center justify-between gap-3'
                }
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">prescriptions</span>
                  <div className="flex flex-col">
                    <span className="font-title text-title-sm">
                      {rxAttached
                        ? `Prescription attached (${prescriberName} · ${prescriberReg || 'Reg Pending'})`
                        : 'Prescription review required before completion'}
                    </span>
                    <span className="font-body text-body-sm">
                      {rxAttached
                        ? approveInline
                          ? 'Pharmacist inline verification checked — bill will complete immediately.'
                          : 'Bill will enter Pharmacist Review Queue upon submission unless approved by a pharmacist.'
                        : 'Rx-flagged items require an attached prescription reference and pharmacist sign-off.'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRxModalOpen(true)}
                    className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-sm whitespace-nowrap"
                  >
                    {rxAttached ? 'Edit Rx Attachment' : 'Attach & Verify Rx'}
                  </button>
                  <Link
                    to="/prescriptions"
                    className="px-3 py-1.5 rounded-sm border border-current font-label text-label-sm whitespace-nowrap"
                  >
                    Open Queue
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Right 4 cols: Totals & Payment */}
          <aside className="xl:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col gap-4">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Bill Summary</h2>

            <div className="flex flex-col gap-2 text-body-md border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Subtotal ({cart.length} items)</span>
                <span className="font-mono text-mono-md tabular-nums">${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pos-discount" className="text-light-on-surface-variant">
                  Discount % (Policy max {session?.store.maxCashierDiscountPct ?? 5}%)
                </label>
                <input
                  id="pos-discount"
                  type="number"
                  min={0}
                  max={50}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-16 px-2 py-0.5 rounded-sm border border-light-outline-variant text-right font-mono text-mono-sm tabular-nums bg-transparent"
                />
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-success dark:text-dark-primary">
                  <span>Discount Savings</span>
                  <span className="font-mono text-mono-md tabular-nums">-${discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">Tax (GST {session?.store.taxRatePct ?? 5}%)</span>
                <span className="font-mono text-mono-md tabular-nums">${taxAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Total Payable</span>
              <span className="font-headline text-headline-lg text-light-primary dark:text-dark-primary tabular-nums">
                ${totalPayable.toFixed(2)}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">Payment Method</span>
              <div className="grid grid-cols-3 gap-2">
                {(['Cash', 'Card', 'UPI'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={
                      paymentMethod === m
                        ? 'px-3 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm'
                        : 'px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm'
                    }
                  >
                    {m}
                  </button>
                ))}
              </div>
              {paymentMethod !== 'Cash' && (
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder={`${paymentMethod} transaction / auth reference`}
                  className="w-full px-3 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-mono-sm"
                />
              )}
            </div>

            {committedSale && (
              <div
                role="status"
                className={
                  committedSale.sale.status === 'Completed'
                    ? 'px-3 py-2 rounded-sm bg-success-container text-on-success-container flex flex-col gap-1'
                    : 'px-3 py-2 rounded-sm bg-warning-container text-on-warning-container flex flex-col gap-1'
                }
              >
                <span className="font-body text-body-sm">
                  {committedSale.sale.status === 'Completed'
                    ? `Invoice ${committedSale.sale.invoiceNumber} committed · Stock deducted once.${
                        committedSale.deduplicated ? ' (Duplicate submission prevented)' : ''
                      }`
                    : committedSale.sale.status === 'Pending Rx'
                    ? `Invoice ${committedSale.sale.invoiceNumber} queued for Pharmacist Review (${committedSale.sale.rxNumber}).`
                    : `Draft bill ${committedSale.sale.invoiceNumber} held.`}
                </span>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setReceiptSale(committedSale.sale)}
                    className="font-label text-label-sm underline"
                  >
                    View Receipt
                  </button>
                  <button type="button" onClick={startNewBill} className="font-label text-label-sm underline">
                    Start Fresh Bill
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={() => submitSale(false)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                <span>{submitting ? 'Committing...' : 'Complete Sale & Print'}</span>
              </button>
              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={() => submitSale(true)}
                className="w-full px-4 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Hold as Draft Bill
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Rx Attachment Modal */}
      {rxModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md">Attach Prescription Reference</h3>
              <button type="button" onClick={() => setRxModalOpen(false)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Prescriber Name</label>
                <input
                  type="text"
                  value={prescriberName}
                  onChange={(e) => setPrescriberName(e.target.value)}
                  placeholder="e.g. Dr. A. Deshmukh"
                  className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Medical Registration #</label>
                <input
                  type="text"
                  value={prescriberReg}
                  onChange={(e) => setPrescriberReg(e.target.value)}
                  placeholder="e.g. Reg #44810"
                  className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Patient Reference</label>
                <input
                  type="text"
                  value={patientRef}
                  onChange={(e) => setPatientRef(e.target.value)}
                  placeholder="e.g. PT-88412"
                  className="px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Scan Attachment Reference</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setAttachmentName(e.target.files?.[0]?.name || '')}
                  className="font-body text-body-sm"
                />
                {attachmentName && <span className="font-mono text-mono-sm text-success">Selected: {attachmentName}</span>}
              </div>
              {hasPermission('rx:review') && (
                <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-2">
                  <label className="inline-flex items-center gap-2 font-label text-label-sm">
                    <input
                      type="checkbox"
                      checked={approveInline}
                      onChange={(e) => setApproveInline(e.target.checked)}
                    />
                    <span>Approve dispensing immediately as Pharmacist</span>
                  </label>
                  {approveInline && (
                    <input
                      type="text"
                      value={rxReviewNote}
                      onChange={(e) => setRxReviewNote(e.target.value)}
                      placeholder="Pharmacist verification note..."
                      className="px-3 py-1.5 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-sm"
                    />
                  )}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRxModalOpen(false)}
                className="px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Save Rx Reference
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant rounded p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between border-b border-light-outline-variant pb-3">
              <div>
                <h3 className="font-headline text-headline-md">{session?.store.name}</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {session?.store.address} · GSTIN {session?.store.gstin}
                </p>
              </div>
              <span className="font-mono text-mono-md">{receiptSale.invoiceNumber}</span>
            </div>
            <div className="flex justify-between font-body text-body-sm text-light-on-surface-variant">
              <span>Cashier: {receiptSale.cashierName}</span>
              <span>
                {new Date(receiptSale.createdAt).toLocaleString()} · {receiptSale.paymentMethod}
              </span>
            </div>
            <table className="w-full text-left border-collapse text-body-sm">
              <thead className="border-b border-light-outline-variant">
                <tr>
                  <th className="py-1.5">Item</th>
                  <th className="py-1.5">Batch</th>
                  <th className="py-1.5 text-right">Qty</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {receiptSale.lines.map((l) => (
                  <tr key={`${l.productId}-${l.batchId}`}>
                    <td className="py-1.5">{l.productName}</td>
                    <td className="py-1.5 font-mono text-mono-sm">{l.batchNumber}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">{l.qty}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">${l.lineTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-1 font-mono text-mono-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>${receiptSale.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax</span>
                <span>${receiptSale.taxAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-title text-title-md pt-1">
                <span>Total Paid ({receiptSale.paymentStatus})</span>
                <span>${receiptSale.totalAmount.toFixed(2)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="px-3 py-1.5 rounded-sm border border-light-outline-variant font-label text-label-sm"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

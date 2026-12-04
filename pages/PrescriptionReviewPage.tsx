import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { PrescriptionRecord } from '../shared/types';

export function PrescriptionReviewPage() {
  const { session, refreshPendingRxCount } = useAuth();
  const [records, setRecords] = useState<PrescriptionRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'Pending' | 'Approved' | 'Rejected'>('all');
  const [reviewNote, setReviewNote] = useState('Dosage and duration match prescription.');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      const res = await apiRequest<{ prescriptions: PrescriptionRecord[] }>('/api/prescriptions');
      setRecords(res.prescriptions);
      setSelectedId((prev) => prev || res.prescriptions.find((r) => r.status === 'Pending')?.id || res.prescriptions[0]?.id || null);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Unable to load prescription queue.' });
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue, session?.store.id]);

  const filteredRecords = records.filter((r) => filter === 'all' || r.status === filter);
  const selected = records.find((r) => r.id === selectedId) || filteredRecords[0] || null;

  useEffect(() => {
    if (selected?.reviewNote) {
      setReviewNote(selected.reviewNote);
    } else {
      setReviewNote('Dosage and duration match prescription.');
    }
  }, [selected?.id]);

  const handleDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!selected) return;
    setMessage(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/prescriptions/${selected.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote }),
      });
      setMessage({
        type: 'success',
        text: `${decision} by Pharmacist · Linked to ${selected.invoiceNumber}.`,
      });
      await Promise.all([loadQueue(), refreshPendingRxCount()]);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Unable to save review decision.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Prescription Review Queue"
      subtitle="Pharmacist-in-Charge verification required before dispensing Rx-flagged items"
      headerActions={
        <Link
          to="/pos"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">point_of_sale</span>
          <span>Return to POS</span>
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          className="inline-flex self-start items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
        >
          {(['all', 'Pending', 'Approved', 'Rejected'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              onClick={() => setFilter(tab)}
              className={
                filter === tab
                  ? 'px-3 py-1 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant font-label text-label-sm'
                  : 'px-3 py-1 rounded-xs text-light-on-surface-variant font-label text-label-sm'
              }
            >
              {tab === 'all' ? `All (${records.length})` : `${tab} (${records.filter((r) => r.status === tab).length})`}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Rx Ref / Sale</th>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Flagged Item</th>
                  <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                      No prescription records match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rx) => {
                    const isSelected = selected?.id === rx.id;
                    return (
                      <tr
                        key={rx.id}
                        onClick={() => {
                          setSelectedId(rx.id);
                          setMessage(null);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                            : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex flex-col">
                            <span className="font-mono text-mono-sm">{rx.rxNumber}</span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">{rx.invoiceNumber}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-title text-title-sm">{rx.flaggedItems.join(', ')}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            role="status"
                            className={
                              rx.status === 'Approved'
                                ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                                : rx.status === 'Rejected'
                                ? 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                                : 'inline-flex px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                            }
                          >
                            {rx.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </section>

          <aside className="xl:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col gap-4">
            {selected ? (
              <>
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-title text-title-md">Inspect {selected.rxNumber}</h2>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {selected.prescriberName} · {selected.prescriberReg} · {selected.patientRef}
                  </span>
                </div>

                <div className="p-4 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Attached Reference (Private Encrypted Store)</span>
                  <span className="font-mono text-mono-sm">{selected.attachmentName} (Verified stored)</span>
                  <div className="mt-1 p-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant flex flex-col gap-1">
                    <span>Rx Ref: {selected.rxNumber} · Linked Sale: {selected.invoiceNumber}</span>
                    {selected.flaggedItems.map((item) => (
                      <span key={item}>• {item}</span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rx-note" className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Pharmacist Review Note
                  </label>
                  <input
                    id="rx-note"
                    type="text"
                    value={reviewNote}
                    disabled={selected.status !== 'Pending'}
                    onChange={(e) => setReviewNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-sm border border-light-outline-variant bg-transparent font-body text-body-md disabled:opacity-60"
                  />
                </div>

                {message && (
                  <div
                    role="status"
                    className={
                      message.type === 'success'
                        ? 'px-3 py-2 rounded-sm bg-success-container text-on-success-container font-body text-body-sm'
                        : 'px-3 py-2 rounded-sm bg-light-error-container text-light-on-error-container font-body text-body-sm'
                    }
                  >
                    {message.text}
                  </div>
                )}

                {selected.status === 'Pending' ? (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('Rejected')}
                      className="px-3 py-2 rounded-sm bg-light-error-container text-light-on-error-container font-label text-label-sm"
                    >
                      Reject with Reason
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDecision('Approved')}
                      className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                    >
                      Approve Dispensing
                    </button>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
                    Reviewed by {selected.reviewerName || 'Pharmacist'} ·{' '}
                    {selected.reviewedAt ? new Date(selected.reviewedAt).toLocaleString() : 'Recorded'}
                  </div>
                )}
              </>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-variant">Select a prescription record to inspect.</p>
            )}
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

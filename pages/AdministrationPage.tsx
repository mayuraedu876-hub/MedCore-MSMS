import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { AuditEvent, StaffMember, StaffRole, StoreBranch, Tenant } from '../shared/types';

interface AdminOverviewResponse {
  staff: StaffMember[];
  store: StoreBranch;
  tenant: Tenant;
  auditEvents: AuditEvent[];
}

const ROLE_OPTIONS: Array<{ value: StaffRole; label: string }> = [
  { value: 'OWNER', label: 'Owner · Admin' },
  { value: 'ADMIN', label: 'Store Administrator' },
  { value: 'PHARMACIST', label: 'Registered Pharmacist' },
  { value: 'CASHIER', label: 'POS Cashier' },
  { value: 'INVENTORY', label: 'Inventory Executive' },
  { value: 'ACCOUNTANT', label: 'Accountant' },
  { value: 'AUDITOR', label: 'Read-Only Auditor' },
];

export function AdministrationPage() {
  const { session, hasPermission, updateActiveStore } = useAuth();
  const canStaff = hasPermission('admin:staff');
  const canSettings = hasPermission('admin:settings');
  const canAudit = hasPermission('admin:audit');

  const [tab, setTab] = useState<'staff-panel' | 'settings-panel' | 'audit-panel'>(
    canStaff ? 'staff-panel' : canSettings ? 'settings-panel' : 'audit-panel'
  );
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Store Settings Form
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    address: '',
    phone: '',
    gstin: '',
    taxRatePct: '5',
    maxCashierDiscountPct: '5',
    expiryWarningDays: '30',
    sessionTimeoutMinutes: '15',
    invoicePrefix: 'INV-2026',
  });

  // Invite Staff Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    role: 'CASHIER' as StaffRole,
    password: '',
  });

  // Audit Filters
  const [auditQuery, setAuditQuery] = useState('');
  const [auditOutcome, setAuditOutcome] = useState<'ALL' | 'Success' | 'Denied' | 'Failed'>('ALL');

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminOverviewResponse>('/api/admin/overview');
      setStaff(res.staff);
      setAuditEvents(res.auditEvents);
      setTenant(res.tenant);
      if (res.store) {
        setSettingsForm({
          name: res.store.name,
          address: res.store.address,
          phone: res.store.phone,
          gstin: res.store.gstin,
          taxRatePct: String(res.store.taxRatePct),
          maxCashierDiscountPct: String(res.store.maxCashierDiscountPct),
          expiryWarningDays: String(res.store.expiryWarningDays),
          sessionTimeoutMinutes: String(res.store.sessionTimeoutMinutes),
          invoicePrefix: res.store.invoicePrefix,
        });
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load administration console.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin, session?.store.id]);

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const created = await apiRequest<StaffMember>('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify(inviteForm),
      });
      setBanner({ type: 'success', text: `Staff member ${created.name} (${created.roleLabel}) invited.` });
      setInviteOpen(false);
      setInviteForm({ name: '', email: '', role: 'CASHIER', password: '' });
      await loadAdmin();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to invite staff member.' });
    }
  };

  const handleStaffUpdate = async (staffId: string, patch: { role?: StaffRole; status?: 'Active' | 'Deactivated' }) => {
    setBanner(null);
    try {
      const updated = await apiRequest<StaffMember>(`/api/admin/staff/${staffId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setBanner({ type: 'success', text: `Updated ${updated.name} · ${updated.roleLabel} (${updated.status}).` });
      await loadAdmin();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to update staff record.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const updated = await apiRequest<StoreBranch>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: settingsForm.name,
          address: settingsForm.address,
          phone: settingsForm.phone,
          gstin: settingsForm.gstin,
          taxRatePct: Number(settingsForm.taxRatePct),
          maxCashierDiscountPct: Number(settingsForm.maxCashierDiscountPct),
          expiryWarningDays: Number(settingsForm.expiryWarningDays),
          sessionTimeoutMinutes: Number(settingsForm.sessionTimeoutMinutes),
          invoicePrefix: settingsForm.invoicePrefix,
        }),
      });
      updateActiveStore(updated);
      setBanner({ type: 'success', text: `Store settings saved for ${updated.name} (${updated.code}) and audited.` });
      await loadAdmin();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to save store settings.' });
    }
  };

  const filteredAudit = auditEvents.filter((evt) => {
    if (auditOutcome !== 'ALL' && evt.outcome !== auditOutcome) return false;
    if (!auditQuery.trim()) return true;
    const q = auditQuery.toLowerCase();
    return (
      evt.actorName.toLowerCase().includes(q) ||
      evt.action.toLowerCase().includes(q) ||
      evt.objectRef.toLowerCase().includes(q) ||
      (evt.reason || '').toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Store Administration"
      subtitle={`Staff roles, store policy settings, and append-only audit log · ${tenant?.cityName || 'Austin, TX'}`}
      headerActions={
        canStaff && tab === 'staff-panel' ? (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
            <span>Invite Staff</span>
          </button>
        ) : null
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

        {/* Segmented Control */}
        <div
          role="tablist"
          aria-label="Administration sections"
          className="inline-flex self-start items-center p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
        >
          {canStaff && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'staff-panel'}
              onClick={() => setTab('staff-panel')}
              className={
                tab === 'staff-panel'
                  ? 'px-3 py-1.5 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm'
                  : 'px-3 py-1.5 rounded-xs text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm'
              }
            >
              Staff &amp; Roles
            </button>
          )}
          {canSettings && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'settings-panel'}
              onClick={() => setTab('settings-panel')}
              className={
                tab === 'settings-panel'
                  ? 'px-3 py-1.5 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm'
                  : 'px-3 py-1.5 rounded-xs text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm'
              }
            >
              Store Settings
            </button>
          )}
          {canAudit && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'audit-panel'}
              onClick={() => setTab('audit-panel')}
              className={
                tab === 'audit-panel'
                  ? 'px-3 py-1.5 rounded-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm'
                  : 'px-3 py-1.5 rounded-xs text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm'
              }
            >
              Audit Log ({auditEvents.length})
            </button>
          )}
        </div>

        {/* Staff & Roles Panel */}
        {tab === 'staff-panel' && canStaff && (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Staff Member</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Email</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Assigned Role</th>
                    <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-label text-label-sm text-light-on-surface-variant">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        Loading staff roster...
                      </td>
                    </tr>
                  ) : (
                    staff.map((member) => {
                      const isSelf = member.id === session?.user.id;
                      return (
                        <tr key={member.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 h-7 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant flex items-center justify-center font-label text-label-sm">
                                {member.initials}
                              </span>
                              <span className="font-title text-title-sm">{member.name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-mono-sm text-light-on-surface-variant">{member.email}</td>
                          <td className="px-3 py-2.5">
                            <select
                              aria-label={`Role for ${member.name}`}
                              value={member.role}
                              disabled={isSelf}
                              onChange={(e) => handleStaffUpdate(member.id, { role: e.target.value as StaffRole })}
                              className="px-2 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-sm disabled:opacity-60"
                            >
                              {ROLE_OPTIONS.map((r) => (
                                <option key={r.value} value={r.value}>
                                  {r.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              role="status"
                              className={
                                member.status === 'Active'
                                  ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                                  : 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                              }
                            >
                              {member.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() =>
                                handleStaffUpdate(member.id, {
                                  status: member.status === 'Active' ? 'Deactivated' : 'Active',
                                })
                              }
                              className="px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm disabled:opacity-40"
                            >
                              {member.status === 'Active' ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Store Settings Panel */}
        {tab === 'settings-panel' && canSettings && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-6 flex flex-col gap-5 max-w-3xl"
          >
            <div>
              <h2 className="font-title text-title-md">Branch Identity &amp; Operational Guardrails</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Configured policies apply to invoices, POS discounts, expiry alerts, and session timeouts for {session?.store.code}.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Store Name</label>
                <input
                  required
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">License / GSTIN</label>
                <input
                  required
                  value={settingsForm.gstin}
                  onChange={(e) => setSettingsForm({ ...settingsForm, gstin: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="font-label text-label-sm">Store Address</label>
                <input
                  required
                  value={settingsForm.address}
                  onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Contact Phone</label>
                <input
                  required
                  value={settingsForm.phone}
                  onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Invoice Prefix</label>
                <input
                  required
                  value={settingsForm.invoicePrefix}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoicePrefix: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Default Tax Rate (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={30}
                  value={settingsForm.taxRatePct}
                  onChange={(e) => setSettingsForm({ ...settingsForm, taxRatePct: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Max Cashier Discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={settingsForm.maxCashierDiscountPct}
                  onChange={(e) => setSettingsForm({ ...settingsForm, maxCashierDiscountPct: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Expiry Warning Window (Days)</label>
                <input
                  type="number"
                  min={7}
                  max={180}
                  value={settingsForm.expiryWarningDays}
                  onChange={(e) => setSettingsForm({ ...settingsForm, expiryWarningDays: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-label-sm">Inactivity Timeout (Minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settingsForm.sessionTimeoutMinutes}
                  onChange={(e) => setSettingsForm({ ...settingsForm, sessionTimeoutMinutes: e.target.value })}
                  className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-mono text-mono-md"
                />
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="submit"
                className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-lg"
              >
                Save Store Policy
              </button>
            </div>
          </form>
        )}

        {/* Audit Log Panel */}
        {tab === 'audit-panel' && canAudit && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <span className="material-symbols-outlined text-[18px] absolute left-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant" aria-hidden="true">
                  search
                </span>
                <input
                  type="text"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filter by actor, action, object ref, or reason..."
                  className="w-full pl-9 pr-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>

              <select
                aria-label="Filter by outcome"
                value={auditOutcome}
                onChange={(e) => setAuditOutcome(e.target.value as any)}
                className="px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
              >
                <option value="ALL">All Outcomes</option>
                <option value="Success">Success</option>
                <option value="Denied">Denied</option>
                <option value="Failed">Failed</option>
              </select>
            </div>

            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Timestamp</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Actor</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Action</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Object</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Details / Reason</th>
                      <th scope="col" className="px-3 py-2.5 font-label text-label-sm text-light-on-surface-variant">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {filteredAudit.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                          No matching audit records found.
                        </td>
                      </tr>
                    ) : (
                      filteredAudit.map((evt) => (
                        <tr key={evt.id} className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                          <td className="px-3 py-2.5 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                            {new Date(evt.timestamp).toLocaleString([], {
                              month: 'short',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-col">
                              <span className="font-body text-body-sm">{evt.actorName}</span>
                              <span className="font-mono text-mono-sm text-light-on-surface-variant">{evt.actorRole}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-mono-sm">{evt.action}</td>
                          <td className="px-3 py-2.5 font-mono text-mono-sm">{evt.objectRef}</td>
                          <td className="px-3 py-2.5 font-body text-body-sm text-light-on-surface-variant">
                            {evt.beforeSummary && evt.afterSummary
                              ? `${evt.beforeSummary} -> ${evt.afterSummary}`
                              : evt.afterSummary || evt.reason || '—'}
                            {evt.reason && evt.afterSummary ? ` · ${evt.reason}` : ''}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              role="status"
                              className={
                                evt.outcome === 'Success'
                                  ? 'inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm'
                                  : 'inline-flex px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm'
                              }
                            >
                              {evt.outcome}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Invite Staff Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleInviteStaff}
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 flex flex-col gap-3"
          >
            <h3 className="font-title text-title-md">Invite Staff Member</h3>
            <input
              required
              placeholder="Full Name"
              value={inviteForm.name}
              onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-md"
            />
            <input
              required
              type="email"
              placeholder="Staff Email"
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-md"
            />
            <select
              value={inviteForm.role}
              onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as StaffRole })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-md"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <input
              required
              type="password"
              minLength={6}
              placeholder="Initial Password (min 6 chars)"
              value={inviteForm.password}
              onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
              className="px-3 py-2 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-transparent font-body text-body-md"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="px-3 py-1.5 rounded-sm border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Create Staff Account
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

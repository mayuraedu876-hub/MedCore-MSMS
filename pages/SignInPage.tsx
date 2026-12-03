import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { StaffRole } from '../shared/types';

export function SignInPage() {
  const { loginWithPassword, loginWithRole } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('rohan.kulkarni@centralpharmacy.local');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const [showReset, setShowReset] = useState(false);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  const routeForRole = (role: StaffRole) => {
    if (role === 'CASHIER') return '/pos';
    if (role === 'PHARMACIST') return '/prescriptions';
    if (role === 'INVENTORY') return '/inventory';
    if (role === 'ACCOUNTANT') return '/reports';
    return '/dashboard';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || !password.trim()) {
      setError('Enter valid staff credentials to continue.');
      return;
    }
    setLoading(true);
    try {
      const session = await loginWithPassword(email.trim(), password);
      navigate(routeForRole(session.user.role));
    } catch (err: any) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleEntry = async (role: StaffRole, targetPath: string) => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await loginWithRole(role);
      navigate(targetPath);
    } catch (err: any) {
      setError(err.message || 'Unable to enter workspace.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || resetPasswordVal.length < 6) {
      setError('Enter your staff email and a new password (min 6 characters).');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), newPassword: resetPasswordVal }),
      });
      setInfo(res.message);
      setPassword(resetPasswordVal);
      setResetPasswordVal('');
      setShowReset(false);
    } catch (err: any) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      <div className="w-full max-w-md flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-11 h-11 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">local_pharmacy</span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">MedCore MSMS</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Central Pharmacy · Staff Portal · Austin, TX
          </p>
        </div>

        {/* Auth Card */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded p-6 flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              {showReset ? 'Set or reset staff password' : 'Sign in to your shift'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Role permissions and session timeouts are enforced server-side.
            </p>
          </div>

          {!showReset ? (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="staff-email" className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  Staff Email or ID
                </label>
                <input
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="staff-password" className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReset(true);
                      setError('');
                    }}
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Reset access
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="staff-password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter staff password"
                    required
                    className="w-full px-3 py-2 pr-10 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showPw ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="px-3 py-2 rounded-sm bg-light-error-container text-light-on-error-container">
                  <span className="font-body text-body-sm">{error}</span>
                </div>
              )}

              {info && (
                <div role="status" className="px-3 py-2 rounded-sm bg-success-container text-on-success-container">
                  <span className="font-body text-body-sm">{info}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors disabled:opacity-60"
              >
                <span className="font-label text-label-lg">{loading ? 'Signing in...' : 'Sign In to Counter'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetSubmit} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="reset-email" className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  Staff Email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-password" className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  New Password
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className="w-full px-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md"
                />
              </div>
              {error && (
                <div role="alert" className="px-3 py-2 rounded-sm bg-light-error-container text-light-on-error-container">
                  <span className="font-body text-body-sm">{error}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="flex-1 px-4 py-2 rounded-sm border border-light-outline-variant font-label text-label-sm"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-4 py-2 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm"
                >
                  Save Password
                </button>
              </div>
            </form>
          )}

          {/* Quick Role Links for Demo Navigation */}
          <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Direct role entry
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleRoleEntry('OWNER', '/dashboard')}
                className="px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary text-center font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-colors whitespace-nowrap"
              >
                Owner Dashboard
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleRoleEntry('CASHIER', '/pos')}
                className="px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary text-center font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-colors whitespace-nowrap"
              >
                Cashier POS
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleRoleEntry('PHARMACIST', '/prescriptions')}
                className="px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary text-center font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-colors whitespace-nowrap"
              >
                Pharmacist Rx
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleRoleEntry('INVENTORY', '/inventory')}
                className="px-3 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary text-center font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-colors whitespace-nowrap"
              >
                Inventory Stock
              </button>
            </div>
          </div>
        </section>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
          Session inactivity expires after 15 minutes · All sign-ins are audited
        </p>
      </div>
    </main>
  );
}

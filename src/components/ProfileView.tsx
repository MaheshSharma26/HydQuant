import { useState, type FormEvent } from 'react';
import { KeyRound, LogOut, User as UserIcon } from 'lucide-react';
import { evaluatePasswordPolicy } from '../shared/passwordPolicy';
import type { AuthUser, PortfolioSnapshot } from '../shared/types';
import { formatCurrency } from '../utils/format';
import { PasswordStrengthBox } from './PasswordStrengthBox';

interface ProfileViewProps {
  user: AuthUser;
  portfolio: PortfolioSnapshot | null;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onUserUpdated: (user: AuthUser) => void;
  onSignOut: () => void;
}

export function ProfileView({
  user,
  portfolio,
  authFetch,
  onUserUpdated,
  onSignOut,
}: ProfileViewProps) {
  // Profile Display Name State
  const [displayName, setDisplayName] = useState(user.display_name);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const newPasswordPolicy = evaluatePasswordPolicy(newPassword, user.email);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const initials =
    user.display_name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'HQ';

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    setIsSavingProfile(true);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: displayName.trim() }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Could not update profile.');
      }
      onUserUpdated(data.user);
      setProfileFeedback({ type: 'success', text: 'Profile display name saved.' });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!newPasswordPolicy.valid || !passwordsMatch) return;
    setPasswordFeedback(null);
    setIsChangingPassword(true);
    try {
      const res = await authFetch('/api/profile/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({
        type: 'success',
        text: 'Your password has been updated with scrypt encryption.',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to change password.',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const memberSince = new Date(user.created_at).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Top Account Identity & Session Header */}
      <section className="rounded-xl border border-amber-300/90 bg-gradient-to-r from-[#FCD72B]/25 via-[#FFFDF4] to-blue-50/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0B1F4B] font-display text-lg font-bold text-[#FCD72B]">
              {initials}
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0B1F4B]">
                {user.display_name}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-mono">{user.email}</span>
                <span aria-hidden="true">·</span>
                <span>Member since {memberSince}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>

        {portfolio && (
          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-amber-200/80 pt-4 sm:grid-cols-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Paper Total Equity</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#0B1F4B]">
                {formatCurrency(portfolio.total_equity, portfolio.account.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Available Cash</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#0B1F4B]">
                {formatCurrency(portfolio.account.cash_balance, portfolio.account.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Active Exchange Desk</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#1D4ED8]">
                {portfolio.account.market} ({portfolio.account.currency})
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Edit Trader Profile */}
        <section className="rounded-xl border border-amber-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#0B1F4B]">
              Profile Details
            </h2>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-xs font-semibold text-[#0B1F4B]"
              >
                Trader Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0B1F4B] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email-readonly"
                className="block text-xs font-semibold text-[#0B1F4B]"
              >
                Account Email
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                readOnly
                value={user.email}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-500"
              />
            </div>

            {profileFeedback && (
              <div
                role="status"
                className={`rounded-md border px-3 py-2 text-xs ${
                  profileFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {profileFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={isSavingProfile}
              className="min-h-[42px] w-full rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {isSavingProfile ? 'Saving...' : 'Save Display Name'}
            </button>
          </form>
        </section>

        {/* Update Password with Combination Criteria Enforcement */}
        <section className="rounded-xl border border-amber-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#0B1F4B]">
              Change Password
            </h2>
          </div>

          <form onSubmit={handleUpdatePassword} className="space-y-3.5">
            <div>
              <label
                htmlFor="profile-current-password"
                className="block text-xs font-semibold text-[#0B1F4B]"
              >
                Current Password
              </label>
              <input
                id="profile-current-password"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0B1F4B] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <PasswordStrengthBox
              id="profile-new-password"
              label="New Combination Password"
              value={newPassword}
              email={user.email}
              onChange={setNewPassword}
              placeholder="Mix uppercase, lowercase, number & symbol"
            />

            <div>
              <label
                htmlFor="profile-confirm-password"
                className="block text-xs font-semibold text-[#0B1F4B]"
              >
                Confirm New Password
              </label>
              <input
                id="profile-confirm-password"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#0B1F4B] focus:border-[#1D4ED8] focus:outline-none"
              />
              {confirmPassword.length > 0 && !passwordsMatch && (
                <p className="mt-1 text-[11px] font-medium text-rose-700">
                  Passwords do not match.
                </p>
              )}
            </div>

            {passwordFeedback && (
              <div
                role="status"
                className={`rounded-md border px-3 py-2 text-xs ${
                  passwordFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {passwordFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={
                isChangingPassword ||
                !currentPassword ||
                !newPasswordPolicy.valid ||
                !passwordsMatch
              }
              className="min-h-[42px] w-full rounded-lg bg-[#0B1F4B] px-4 py-2 text-xs font-semibold text-[#FCD72B] hover:bg-[#132F6B] disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
            >
              {isChangingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

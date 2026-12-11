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
  const [displayName, setDisplayName] = useState(user.display_name);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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
      {/* Top Account Identity Header */}
      <section className="rounded-[2px] border border-[#E5C27D]/30 bg-[#121212] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[2px] border border-[#E5C27D]/45 bg-[#1B1710] font-editorial text-lg font-bold text-[#E5C27D]">
              {initials}
            </div>
            <div>
              <h1 className="font-editorial text-2xl font-bold tracking-tight text-white">
                {user.display_name}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                <span className="font-mono">{user.email}</span>
                <span aria-hidden="true">·</span>
                <span>Member since {memberSince}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-rose-500/40 bg-rose-950/25 px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-rose-300 hover:bg-rose-950/50 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>

        {portfolio && (
          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
            <div>
              <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                Paper Total Equity
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {formatCurrency(portfolio.total_equity, portfolio.account.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                Available Virtual Cash
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-[#E5C27D]">
                {formatCurrency(portfolio.account.cash_balance, portfolio.account.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">
                Active Exchange Desk
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {portfolio.account.market} ({portfolio.account.currency})
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Edit Trader Profile */}
        <section className="rounded-[2px] border border-white/10 bg-[#121212] p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-[#E5C27D]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-white">Profile Details</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-xs font-semibold text-neutral-300"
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
                className="mt-1.5 min-h-[42px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 text-sm text-white focus:border-[#E5C27D] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email-readonly"
                className="block text-xs font-semibold text-neutral-300"
              >
                Account Email
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                readOnly
                value={user.email}
                className="mt-1.5 min-h-[42px] w-full rounded-[2px] border border-white/10 bg-[#0D0D0D] px-3 font-mono text-xs text-neutral-500"
              />
            </div>

            {profileFeedback && (
              <div
                role="status"
                className={`rounded-[2px] border px-3 py-2 text-xs ${
                  profileFeedback.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                }`}
              >
                {profileFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={isSavingProfile}
              className="cred-btn-primary min-h-[42px] w-full rounded-[2px] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-50"
            >
              {isSavingProfile ? 'Saving...' : 'Save Display Name'}
            </button>
          </form>
        </section>

        {/* Update Password */}
        <section className="rounded-[2px] border border-white/10 bg-[#121212] p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#E5C27D]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-white">Change Password</h2>
          </div>

          <form onSubmit={handleUpdatePassword} className="space-y-3.5">
            <div>
              <label
                htmlFor="profile-current-password"
                className="block text-xs font-semibold text-neutral-300"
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
                className="mt-1.5 min-h-[42px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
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
                className="block text-xs font-semibold text-neutral-300"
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
                className="mt-1.5 min-h-[42px] w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 text-sm text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
              />
              {confirmPassword.length > 0 && !passwordsMatch && (
                <p className="mt-1 text-[11px] font-medium text-rose-400">
                  Passwords do not match.
                </p>
              )}
            </div>

            {passwordFeedback && (
              <div
                role="status"
                className={`rounded-[2px] border px-3 py-2 text-xs ${
                  passwordFeedback.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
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
              className="cred-btn-primary min-h-[42px] w-full rounded-[2px] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isChangingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

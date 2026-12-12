import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Coins,
  HelpCircle,
  Mail,
  Phone,
  Shield,
  Trash2,
  Wallet,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SupportTicketRecord } from '../../shared/contracts';
import {
  changeUserPassword,
  deleteCurrentAccount,
  mapFirebaseAuthError,
  resendVerificationEmail,
} from '../authentication/authService';
import { useApp } from '../contexts/AppContext';
import { platformApiService } from '../services/platformApiService';
import { ALL_LANGUAGES } from '../utilities/ottLogic';

const PROFILE_META_KEY = 'matinixx_viewer_profile_meta_v1';

interface ViewerProfileMeta {
  dateOfBirth: string;
  country: string;
  phone: string;
}

export function AccountSettingsPage() {
  const {
    user,
    preferences,
    updatePreferences,
    clearSearchHistory,
    clearWatchHistory,
    pushToast,
  } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [profileMeta, setProfileMeta] = useState<ViewerProfileMeta>(() => {
    try {
      const raw = window.localStorage.getItem(PROFILE_META_KEY);
      if (raw) return JSON.parse(raw) as ViewerProfileMeta;
    } catch {
      // ignore
    }
    return { dateOfBirth: '', country: 'India', phone: '' };
  });

  const [newPassword, setNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmDeleteInput, setConfirmDeleteInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  // Support Tickets
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [ticketCategory, setTicketCategory] = useState<SupportTicketRecord['category']>('wallet_withdrawal');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    platformApiService
      .getSupportTickets()
      .then((res) => setTickets(res.tickets))
      .catch(() => {});
  }, [user]);

  const handleSaveProfileDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePreferences({ displayName: displayName.trim() || 'Viewer' });
    try {
      window.localStorage.setItem(PROFILE_META_KEY, JSON.stringify(profileMeta));
    } catch {
      // ignore storage quota errors
    }
    pushToast('Viewer profile and playback preferences saved', 'success');
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    setActionError(null);
    if (newPassword.length < 6) {
      setActionError('New password must be at least 6 characters.');
      return;
    }
    try {
      await changeUserPassword(newPassword);
      setNewPassword('');
      setPasswordStatus('Password updated successfully.');
    } catch (err) {
      setActionError(mapFirebaseAuthError(err));
    }
  };

  const handleResendVerification = async () => {
    try {
      await resendVerificationEmail();
      pushToast('Verification email sent. Check your inbox.', 'success');
    } catch (err) {
      pushToast(mapFirebaseAuthError(err), 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (confirmDeleteInput !== 'DELETE') return;
    try {
      await deleteCurrentAccount();
      pushToast('Your MATINIXX account has been permanently deleted.', 'info');
      setConfirmDeleteOpen(false);
      navigate('/');
    } catch (err) {
      setActionError(mapFirebaseAuthError(err));
      setConfirmDeleteOpen(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!user) {
      setActionError('Sign in to submit a tracked support ticket.');
      return;
    }
    if (!ticketSubject.trim() || !ticketDescription.trim()) {
      setActionError('Please enter both a subject and a detailed description.');
      return;
    }
    setTicketSubmitting(true);
    try {
      const { ticket } = await platformApiService.createSupportTicket({
        category: ticketCategory,
        subject: ticketSubject.trim(),
        description: ticketDescription.trim(),
      });
      setTickets((prev) => [ticket, ...prev]);
      setTicketSubject('');
      setTicketDescription('');
      pushToast('Support ticket submitted.', 'success');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setTicketSubmitting(false);
    }
  };

  return (
    <div className="pt-24 pb-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A] mb-1">
          Viewer Account Dashboard
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0]">
          Profile &amp; Account Settings
        </h1>
        <p className="text-sm text-[#B8BEC6]/75 mt-1">
          Manage your MATINIXX viewer identity, language &amp; playback quality, Watch &amp; Earn wallet, privacy, and support tickets.
        </p>
      </div>

      {/* Quick Navigation Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          to="/watch-and-earn"
          className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10 hover:border-[#D8006C]/75 transition-colors"
        >
          <Coins className="w-5 h-5 text-[#FF3B9A] mb-2" />
          <p className="text-sm font-semibold text-white">Watch &amp; Earn</p>
          <p className="text-xs text-zinc-400 mt-0.5">Verified minutes &amp; rate</p>
        </Link>
        <Link
          to="/wallet"
          className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10 hover:border-[#D8006C]/75 transition-colors"
        >
          <Wallet className="w-5 h-5 text-[#FF3B9A] mb-2" />
          <p className="text-sm font-semibold text-white">Cash Wallet</p>
          <p className="text-xs text-zinc-400 mt-0.5">INR ledger &amp; withdrawals</p>
        </Link>
        <Link
          to="/history"
          className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10 hover:border-[#D8006C]/75 transition-colors"
        >
          <Clock className="w-5 h-5 text-[#B8BEC6] mb-2" />
          <p className="text-sm font-semibold text-white">Watch History</p>
          <p className="text-xs text-zinc-400 mt-0.5">Resume playback</p>
        </Link>
        <Link
          to="/my-list"
          className="p-4 rounded-xl bg-[#0D0D0F] border border-white/10 hover:border-[#D8006C]/75 transition-colors"
        >
          <Bookmark className="w-5 h-5 text-[#B8BEC6] mb-2" />
          <p className="text-sm font-semibold text-white">My Watchlist</p>
          <p className="text-xs text-zinc-400 mt-0.5">Saved titles</p>
        </Link>
      </div>

      {actionError && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200" role="alert">
          {actionError}
        </div>
      )}

      {/* Account Overview */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Account Identity &amp; Status</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {user
                ? `Signed in as ${user.email || user.phoneNumber || 'Verified Viewer'} · Account Status: Active (100% Free OTT)`
                : 'Browsing as Guest — sign in to verify Watch & Earn minutes and sync across devices'}
            </p>
          </div>
          {!user ? (
            <Link
              to="/login"
              className="px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs whitespace-nowrap self-start hover:bg-[#F20A7E]"
            >
              Sign In / Register
            </Link>
          ) : !user.emailVerified && user.email ? (
            <button
              type="button"
              onClick={handleResendVerification}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] text-xs font-semibold cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              Verify Email to Enable Rewards &amp; Sync
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-emerald-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Verified Viewer Account
              </span>
              {user.phoneNumber && (
                <span className="inline-flex items-center gap-1 text-[#B8BEC6]">
                  <Phone className="w-3.5 h-3.5 text-[#FF3B9A]" />
                  {user.phoneNumber}
                </span>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSaveProfileDetails} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="acc-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Full / Display Name
            </label>
            <input
              id="acc-name"
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="acc-phone" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Mobile Number (Optional)
            </label>
            <input
              id="acc-phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={user?.phoneNumber || profileMeta.phone}
              onChange={(e) => setProfileMeta((m) => ({ ...m, phone: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="acc-dob" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Date of Birth (Age Eligibility)
            </label>
            <input
              id="acc-dob"
              type="date"
              value={profileMeta.dateOfBirth}
              onChange={(e) => setProfileMeta((m) => ({ ...m, dateOfBirth: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="acc-country" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Country / Region
            </label>
            <select
              id="acc-country"
              value={profileMeta.country}
              onChange={(e) => setProfileMeta((m) => ({ ...m, country: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            >
              <option value="India">India (INR ₹ Payouts)</option>
              <option value="United Arab Emirates">United Arab Emirates</option>
              <option value="Singapore">Singapore</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="United States">United States</option>
            </select>
          </div>

          <div>
            <label htmlFor="acc-lang" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Preferred Content Language
            </label>
            <select
              id="acc-lang"
              value={preferences.preferredLanguage}
              onChange={(e) => void updatePreferences({ preferredLanguage: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            >
              {ALL_LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="acc-sub" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Default Subtitles
            </label>
            <select
              id="acc-sub"
              value={preferences.subtitleLanguage}
              onChange={(e) => void updatePreferences({ subtitleLanguage: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            >
              <option value="Off">Off</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="French">French</option>
              <option value="German">German</option>
              <option value="Spanish">Spanish</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="acc-qual" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Streaming Quality Preference
            </label>
            <select
              id="acc-qual"
              value={preferences.playbackQualityPreference}
              onChange={(e) =>
                void updatePreferences({
                  playbackQualityPreference: e.target.value as typeof preferences.playbackQualityPreference,
                })
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            >
              <option value="auto">Auto (Adaptive Bitrate)</option>
              <option value="360p">360p Data Saver</option>
              <option value="480p">480p Standard</option>
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
              <option value="1440p">1440p QHD</option>
              <option value="4K">4K UHD</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex flex-wrap gap-6 pt-2">
            <label className="inline-flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.autoplayNextEpisode}
                onChange={(e) => void updatePreferences({ autoplayNextEpisode: e.target.checked })}
                className="accent-[#D8006C] w-4 h-4"
              />
              Auto-play next episode
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.autoplayPreviews}
                onChange={(e) => void updatePreferences({ autoplayPreviews: e.target.checked })}
                className="accent-[#D8006C] w-4 h-4"
              />
              Auto-rotate hero previews
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.emailNotifications}
                onChange={(e) => void updatePreferences({ emailNotifications: e.target.checked })}
                className="accent-[#D8006C] w-4 h-4"
              />
              Monthly reward statement emails
            </label>
          </div>

          <div className="sm:col-span-2 pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </section>

      {/* Change Password (for signed-in users) */}
      {user && (
        <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10">
          <h2 className="font-display text-lg font-bold text-white mb-1">Security &amp; Password</h2>
          <p className="text-xs text-zinc-400 mb-4">
            Update your email/password login credentials. (Google-only accounts manage passwords via Google Account.)
          </p>
          <form onSubmit={handlePasswordChange} className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              aria-label="New password"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Update Password
            </button>
          </form>
          {passwordStatus && <p className="text-xs text-emerald-400 mt-2">{passwordStatus}</p>}
        </section>
      )}

      {/* Support & Help Ticket Desk */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#FF3B9A]" />
          <h2 className="font-display text-lg font-bold text-white">Support Ticket Desk</h2>
        </div>
        <p className="text-xs text-zinc-400">
          Need help with playback, Watch &amp; Earn verification, KYC, or withdrawals? Submit a tracked ticket to MATINIXX Support.
        </p>

        <form onSubmit={handleSubmitTicket} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ticket-cat" className="block text-xs text-zinc-300 mb-1">
              Category
            </label>
            <select
              id="ticket-cat"
              value={ticketCategory}
              onChange={(e) => setTicketCategory(e.target.value as SupportTicketRecord['category'])}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            >
              <option value="wallet_withdrawal">Watch &amp; Earn / Withdrawal</option>
              <option value="playback">Playback &amp; Streaming</option>
              <option value="account_deletion">Account &amp; Deletion Request</option>
              <option value="advertiser">Advertiser Inquiry</option>
              <option value="partner">Strategic Partner Inquiry</option>
              <option value="general">General Support</option>
            </select>
          </div>
          <div>
            <label htmlFor="ticket-subject" className="block text-xs text-zinc-300 mb-1">
              Subject
            </label>
            <input
              id="ticket-subject"
              type="text"
              maxLength={120}
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Brief summary of your question"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ticket-desc" className="block text-xs text-zinc-300 mb-1">
              Description
            </label>
            <textarea
              id="ticket-desc"
              rows={3}
              maxLength={1500}
              value={ticketDescription}
              onChange={(e) => setTicketDescription(e.target.value)}
              placeholder="Include session date, withdrawal reference, or device details..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={ticketSubmitting}
              className="px-5 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer"
            >
              {ticketSubmitting ? 'Submitting…' : 'Submit Support Ticket'}
            </button>
          </div>
        </form>

        {tickets.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2">
            <p className="text-xs font-semibold text-[#B8BEC6]">Your Recent Tickets</p>
            {tickets.slice(0, 5).map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl bg-[#000000] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{t.subject}</p>
                  <p className="text-zinc-400">
                    {t.category.replace('_', ' ')} · {new Date(t.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-white/10 text-[#FF3B9A] font-semibold uppercase text-[11px]">
                  {t.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & History Controls */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#FF3B9A]" />
          <h2 className="font-display text-lg font-bold text-white">Privacy &amp; Activity</h2>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/history"
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
          >
            View Viewing History
          </Link>
          <button
            type="button"
            onClick={() => void clearSearchHistory()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            Clear Search History
          </button>
          <button
            type="button"
            onClick={() => void clearWatchHistory()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            Clear Viewing History
          </button>
          <Link
            to="/profiles/manage"
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
          >
            Manage Profiles &amp; PINs
          </Link>
        </div>
      </section>

      {/* Danger Zone: Delete Account with Explicit Confirmation */}
      {user && (
        <section className="p-6 rounded-2xl bg-rose-950/20 border border-rose-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-rose-300">Account Deletion Request</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Permanently remove your MATINIXX viewer login and synced profile settings. Financial audit records are retained per statutory compliance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteOpen(true);
              setConfirmDeleteInput('');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete Account
          </button>
        </section>
      )}

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[#0D0D0F] border border-rose-500/35 rounded-2xl p-6">
            <div className="flex items-center gap-2 text-rose-400 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <h2 className="font-display text-lg font-bold">Confirm Account Deletion</h2>
            </div>
            <p className="text-xs text-zinc-300 mb-4">
              Type <span className="font-mono font-bold text-white">DELETE</span> below to permanently delete your viewer account.
            </p>
            <input
              type="text"
              value={confirmDeleteInput}
              onChange={(e) => setConfirmDeleteInput(e.target.value)}
              placeholder="Type DELETE"
              aria-label="Confirm deletion text"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono mb-4"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={confirmDeleteInput !== 'DELETE'}
                onClick={handleDeleteAccount}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm disabled:opacity-40 cursor-pointer"
              >
                Permanently Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white/10 text-zinc-200 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

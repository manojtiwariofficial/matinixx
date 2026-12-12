import { Bell, CheckCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PlatformNotificationRecord, PlatformNotificationType } from '../../shared/contracts';
import { useApp } from '../contexts/AppContext';
import { platformApiService } from '../services/platformApiService';

const CATEGORY_LABELS: Record<'all' | PlatformNotificationType, string> = {
  all: 'All Updates',
  new_content: 'New Content',
  new_episode: 'New Episode',
  reward_rate_published: 'Reward Rate',
  reward_credited: 'Reward Credited',
  withdrawal_received: 'Withdrawal Received',
  payout_completed: 'Payout Confirmed',
  payout_failed: 'Payout Failed',
  account_verification: 'Verification',
  policy_changes: 'Policy Changes',
};

const FILTER_OPTIONS: Array<'all' | PlatformNotificationType> = [
  'all',
  'new_content',
  'new_episode',
  'reward_rate_published',
  'reward_credited',
  'withdrawal_received',
  'payout_completed',
  'payout_failed',
  'account_verification',
  'policy_changes',
];

export function NotificationsPage() {
  const { user, preferences, updatePreferences, pushToast, markAllNotificationsRead } = useApp();
  const [serverNotifications, setServerNotifications] = useState<PlatformNotificationRecord[]>([]);
  const [truthfulnessNotice, setTruthfulnessNotice] = useState<string>('');
  const [filter, setFilter] = useState<'all' | PlatformNotificationType>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getNotificationsFeed();
      setServerNotifications(res.notifications);
      setTruthfulnessNotice(res.truthfulnessNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed, user]);

  const handleMarkRead = async (item: PlatformNotificationRecord) => {
    if (item.isRead || !user) return;
    try {
      await platformApiService.markServerNotificationRead(item.id);
      setServerNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
    } catch {
      // ignore if guest
    }
  };

  const handleMarkAllRead = async () => {
    markAllNotificationsRead();
    if (!user) return;
    try {
      await platformApiService.markAllServerNotificationsRead();
      setServerNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      pushToast('All notifications marked as read', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update notifications.');
    }
  };

  const filtered =
    filter === 'all'
      ? serverNotifications
      : serverNotifications.filter((n) => n.type === filter);

  return (
    <div className="pt-24 pb-16 max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A]">
            MATINIXX Verified Alerts
          </p>
          <h1 className="font-display text-3xl font-bold text-[#ECEEF0] mt-1">Notifications</h1>
          <p className="text-sm text-[#B8BEC6]/80 mt-1">
            New releases, episode drops, monthly reward publications, wallet credits, payout status,
            verification, and policy updates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#FF3B9A]" />
            Refresh
          </button>
          {user && serverNotifications.some((n) => !n.isRead) && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] hover:bg-[#F20A7E] text-xs font-bold cursor-pointer"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {/* Payout Truthfulness Notice */}
      <div className="p-4 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/75 flex items-start gap-3 text-xs text-[#B8BEC6]">
        <ShieldCheck className="w-4 h-4 text-[#FF3B9A] shrink-0 mt-0.5" />
        <p>
          <strong className="text-white">Verified Payout Honesty Guarantee:</strong>{' '}
          {truthfulnessNotice ||
            'MATINIXX never sends false payout completion alerts. A payout is marked completed only after verified payment provider confirmation.'}
        </p>
      </div>

      {/* Preferences Bar */}
      <div className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <label className="inline-flex items-center gap-2.5 text-sm text-[#ECEEF0] cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.emailNotifications}
              onChange={(e) => void updatePreferences({ emailNotifications: e.target.checked })}
              className="accent-[#D8006C] w-4 h-4"
            />
            Email release &amp; wallet alerts
          </label>
          <label className="inline-flex items-center gap-2.5 text-sm text-[#ECEEF0] cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.pushNotifications}
              onChange={(e) => void updatePreferences({ pushNotifications: e.target.checked })}
              className="accent-[#D8006C] w-4 h-4"
            />
            Browser push notifications (FCM-ready)
          </label>
        </div>
        <Link to="/analytics" className="text-xs font-semibold text-[#FF3B9A] hover:underline">
          View Viewer Analytics →
        </Link>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Notification categories">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            role="tab"
            aria-selected={filter === opt}
            onClick={() => setFilter(opt)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              filter === opt
                ? 'bg-[#D8006C] text-[#ECEEF0]'
                : 'bg-[#0D0D0F] text-[#B8BEC6] border border-white/10 hover:text-white'
            }`}
          >
            {CATEGORY_LABELS[opt]}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-400">Loading verified notifications…</p>
      ) : filtered.length > 0 ? (
        <div className="space-y-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className={`p-4 sm:p-5 rounded-2xl border transition-colors ${
                item.isRead
                  ? 'bg-[#0D0D0F] border-white/[0.06]'
                  : 'bg-[#141417] border-[#D8006C]/75'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#FF3B9A] uppercase tracking-wide">
                      {CATEGORY_LABELS[item.type]}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400 tabular-nums">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                    {item.isSandbox && (
                      <span className="px-2 py-0.5 rounded bg-[#D8006C]/25 text-[#FF3B9A] text-[10px] font-semibold uppercase">
                        Sandbox Mode
                      </span>
                    )}
                    {item.providerConfirmed && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold uppercase">
                        Provider Confirmed
                      </span>
                    )}
                    {!item.isRead && (
                      <span className="text-white font-semibold">· Unread</span>
                    )}
                  </div>

                  <h2 className="font-display text-base sm:text-lg font-bold text-[#ECEEF0]">
                    {item.title}
                  </h2>
                  <p className="text-sm text-[#B8BEC6]/85 leading-relaxed">{item.message}</p>

                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    {item.actionUrl && (
                      <Link
                        to={item.actionUrl}
                        onClick={() => void handleMarkRead(item)}
                        className="text-xs font-semibold text-[#FF3B9A] hover:underline"
                      >
                        Open Details →
                      </Link>
                    )}
                    {user && !item.isRead && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(item)}
                        className="text-xs font-medium text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="p-12 rounded-2xl bg-[#0D0D0F] border border-white/10 text-center">
          <Bell className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-white mb-2">No notifications in this category</h2>
          <p className="text-sm text-zinc-400">
            Verified alerts for releases, monthly reward rates, wallet credits, and payouts will appear here.
          </p>
        </div>
      )}
    </div>
  );
}

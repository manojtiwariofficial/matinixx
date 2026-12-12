import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Gift,
  Info,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PayoutMethod } from '../../shared/contracts';
import { useApp } from '../contexts/AppContext';
import {
  formatInrFromPaise,
  platformApiService,
  type WalletOverviewResponse,
} from '../services/platformApiService';

export function WalletPage() {
  const { user, pushToast } = useApp();
  const [data, setData] = useState<WalletOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Withdrawal Form
  const [amountRupees, setAmountRupees] = useState<string>('100');
  const [method, setMethod] = useState<PayoutMethod>('upi');
  const [upiId, setUpiId] = useState<string>('');
  const [bankAccountHolder, setBankAccountHolder] = useState<string>('');
  const [bankAccountNumber, setBankAccountNumber] = useState<string>('');
  const [bankIfsc, setBankIfsc] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await platformApiService.getWallet();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet ledger.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const parsedRupees = Number(amountRupees);
    if (!Number.isFinite(parsedRupees) || parsedRupees < 100) {
      setFormError('Minimum cash withdrawal amount is ₹100.00. Balances under ₹100 automatically carry forward.');
      return;
    }
    const amountPaise = Math.round(parsedRupees * 100);

    if (data && amountPaise > data.wallet.availableBalancePaise) {
      setFormError(
        `Insufficient available balance. Current available balance is ${formatInrFromPaise(data.wallet.availableBalancePaise)}.`
      );
      return;
    }

    if (method === 'upi' && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(upiId.trim())) {
      setFormError('Enter a valid UPI ID (for example: name@upi or mobile@okhdfcbank).');
      return;
    }

    if (method === 'bank_transfer') {
      if (bankAccountHolder.trim().length < 2) {
        setFormError('Enter the bank account holder name.');
        return;
      }
      if (!/^\d{9,18}$/.test(bankAccountNumber.trim())) {
        setFormError('Enter a valid 9–18 digit bank account number.');
        return;
      }
      if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(bankIfsc.trim())) {
        setFormError('Enter a valid 11-character Indian IFSC code (e.g., HDFC0001234).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await platformApiService.requestWithdrawal({
        amountPaise,
        method,
        upiId: method === 'upi' ? upiId.trim() : undefined,
        bankAccountHolder: method === 'bank_transfer' ? bankAccountHolder.trim() : undefined,
        bankAccountNumber: method === 'bank_transfer' ? bankAccountNumber.trim() : undefined,
        bankIfsc: method === 'bank_transfer' ? bankIfsc.trim().toUpperCase() : undefined,
        idempotencyKey,
      });
      setFormSuccess(
        `Withdrawal request ${res.request.id} submitted (${formatInrFromPaise(res.request.amountPaise)}) and queued for Finance review.`
      );
      pushToast('Withdrawal request submitted for review', 'success');
      await loadWallet();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit withdrawal request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="pt-28 pb-20 max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] flex items-center justify-center mx-auto">
          <Wallet className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">MATINIXX Cash &amp; Bonus Wallet</h1>
        <p className="text-sm text-[#B8BEC6]/80 max-w-xl mx-auto leading-relaxed">
          Sign in to view your reconciled Cash Reward Wallet (₹100 daily cap, ₹100 minimum UPI/bank withdrawal)
          and your separate non-cash Promotional Bonus Wallet with immutable ledger history.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/login"
            className="px-6 py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
          >
            Sign In to Open Wallet
          </Link>
          <Link
            to="/watch-and-earn"
            className="px-6 py-3 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15"
          >
            How Watch &amp; Earn Works
          </Link>
        </div>
      </div>
    );
  }

  const wallet = data?.wallet;

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FF3B9A] mb-1">
            INR Reward Ledger &amp; Payouts
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#ECEEF0]">
            Viewer Cash Wallet
          </h1>
          <p className="text-sm text-[#B8BEC6]/80 mt-1">
            Server-verified immutable cash ledger in INR (₹). Minimum withdrawal ₹100.00; smaller balances carry forward automatically.
          </p>
        </div>

        <Link
          to="/watch-and-earn"
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white self-start sm:self-auto"
        >
          View Watch &amp; Earn Formula
        </Link>
      </div>

      {/* Explicit Sandbox/Test Payout Mode Notice */}
      <section className="p-4 rounded-xl bg-[#D8006C]/20 border border-[#D8006C]/70 flex items-start gap-3 text-xs sm:text-sm text-[#ECEEF0]">
        <Info className="w-5 h-5 text-[#FF3B9A] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-[#FF3B9A]">Sandbox / Test Payout Mode Active: </span>
          {data?.payoutModeNotice ||
            'Payout transactions currently operate in auditable Sandbox / Test Payout Mode until live RazorpayX / Cashfree payout credentials are approved and enabled on the server. No real bank or UPI debit occurs in Sandbox Mode.'}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 6 Balance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          {
            label: 'Total Lifetime Rewards',
            value: wallet ? formatInrFromPaise(wallet.totalLifetimeRewardsPaise) : '₹0.00',
            accent: 'text-white',
          },
          {
            label: 'Pending Rewards',
            value: wallet ? formatInrFromPaise(wallet.pendingRewardsPaise) : '₹0.00',
            accent: 'text-[#B8BEC6]',
          },
          {
            label: 'Available Balance',
            value: wallet ? formatInrFromPaise(wallet.availableBalancePaise) : '₹0.00',
            accent: 'text-[#FF3B9A]',
          },
          {
            label: 'Reserved for Payout',
            value: wallet ? formatInrFromPaise(wallet.reservedForWithdrawalPaise) : '₹0.00',
            accent: 'text-[#FF3B9A]',
          },
          {
            label: 'Total Withdrawn',
            value: wallet ? formatInrFromPaise(wallet.withdrawnPaise) : '₹0.00',
            accent: 'text-emerald-400',
          },
          {
            label: 'Carry Forward / Reversed',
            value: wallet
              ? `${formatInrFromPaise(wallet.carryForwardPaise)} / ${formatInrFromPaise(wallet.reversedPaise)}`
              : '₹0.00 / ₹0.00',
            accent: 'text-zinc-300',
          },
        ].map((card) => (
          <article key={card.label} className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/10">
            <p className="text-[11px] font-medium text-zinc-400">{card.label}</p>
            <p className={`font-display text-xl font-bold mt-2 tabular-nums ${card.accent}`}>
              {loading ? '—' : card.value}
            </p>
          </article>
        ))}
      </div>

      {/* Dual Wallet Separation Banner: Daily ₹100 Cash Cap + Non-Cash Promotional Bonus Wallet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 p-5 rounded-2xl bg-[#0D0D0F] border border-[#D8006C]/75 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FF3B9A]">
                A. Cash Reward Wallet · Daily Cap Monitor
              </p>
              <h2 className="font-display text-lg font-bold text-white mt-0.5">
                Today&apos;s Verified Cash Progress
              </h2>
            </div>
            {data?.ledgerReconciliation && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  data.ledgerReconciliation.balanced
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {data.ledgerReconciliation.balanced ? 'Ledger Reconciled' : 'Reconciling'}
              </span>
            )}
          </div>
          {(() => {
            const cap = data?.dailyCashLimitPaise ?? 10_000;
            const today = data?.todayEarnedPaise ?? 0;
            const pct = cap > 0 ? Math.min(100, Math.round((today / cap) * 100)) : 0;
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-zinc-300">
                    Earned Today: <strong className="text-white">{formatInrFromPaise(today)}</strong>
                  </span>
                  <span className="text-[#FF3B9A] font-semibold">
                    Daily Limit: {formatInrFromPaise(cap)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-[#D8006C] rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[11px] text-zinc-400">
                  Cash earnings come strictly from funded advertising revenue (25% pool) with a ₹100 daily cap per viewer.
                  Minimum withdrawal: {formatInrFromPaise(data?.minimumWithdrawalPaise ?? 10_000)}.
                </p>
              </div>
            );
          })()}
        </section>

        <section
          aria-label="Promotional Bonus Wallet"
          className="lg:col-span-6 p-5 rounded-2xl bg-[#0D0D0F] border border-sky-400/25 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5" />
                B. Promotional Bonus Wallet (Non-Cash)
              </p>
              <h2 className="font-display text-2xl font-bold text-white mt-1 tabular-nums">
                {data?.promotionalWallet
                  ? formatInrFromPaise(data.promotionalWallet.availableBonusPaise)
                  : '₹0.00'}{' '}
                <span className="text-xs font-semibold text-sky-300 uppercase align-middle">Bonus Credits</span>
              </h2>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-[11px] font-semibold text-sky-200 whitespace-nowrap">
              Not Withdrawable
            </span>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {data?.promotionalWallet?.redemptionEligibilityNotice ||
              'Promotional credits are strictly separate platform bonus credits for eligible in-app content perks only. They are never real cash and cannot be withdrawn via UPI or bank transfer.'}
          </p>
          {data?.promotionalTransactions && data.promotionalTransactions.length > 0 && (
            <div className="pt-1 space-y-1.5 max-h-24 overflow-y-auto">
              {data.promotionalTransactions.slice(0, 3).map((pt) => (
                <div
                  key={pt.id}
                  className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-[#000000] border border-white/10"
                >
                  <span className="text-[#B8BEC6] truncate pr-2">{pt.description}</span>
                  <span className="text-sky-300 font-semibold shrink-0 tabular-nums">
                    +{formatInrFromPaise(pt.amountPaise)} · Exp {new Date(pt.expiresAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Withdrawal Form + Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">Request Cash Withdrawal</h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              KYC: {wallet?.kycStatus || 'verified'}
            </span>
          </div>

          <p className="text-xs text-zinc-400">
            Minimum withdrawal is ₹100.00. Funds are atomically reserved in your ledger upon submission and reviewed by Finance before payout dispatch.
          </p>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200" role="alert">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formSuccess}</span>
            </div>
          )}

          <form onSubmit={handleWithdrawalSubmit} className="space-y-4">
            <div>
              <label htmlFor="wd-amount" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Withdrawal Amount (INR ₹)
              </label>
              <input
                id="wd-amount"
                type="number"
                min={100}
                step="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMethod('upi')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  method === 'upi'
                    ? 'bg-[#D8006C]/25 border-[#D8006C] text-[#FF3B9A]'
                    : 'bg-[#000000] border-white/10 text-zinc-300'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                UPI Transfer
              </button>
              <button
                type="button"
                onClick={() => setMethod('bank_transfer')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  method === 'bank_transfer'
                    ? 'bg-[#D8006C]/25 border-[#D8006C] text-[#FF3B9A]'
                    : 'bg-[#000000] border-white/10 text-zinc-300'
                }`}
              >
                <Building2 className="w-4 h-4" />
                Bank Transfer (IMPS/NEFT)
              </button>
            </div>

            {method === 'upi' ? (
              <div>
                <label htmlFor="wd-upi" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Verified UPI ID
                </label>
                <input
                  id="wd-upi"
                  type="text"
                  placeholder="yourname@okaxis"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="wd-holder" className="block text-xs font-medium text-zinc-300 mb-1">
                    Account Holder Name
                  </label>
                  <input
                    id="wd-holder"
                    type="text"
                    value={bankAccountHolder}
                    onChange={(e) => setBankAccountHolder(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="wd-acct" className="block text-xs font-medium text-zinc-300 mb-1">
                    Account Number
                  </label>
                  <input
                    id="wd-acct"
                    type="text"
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="wd-ifsc" className="block text-xs font-medium text-zinc-300 mb-1">
                    IFSC Code
                  </label>
                  <input
                    id="wd-ifsc"
                    type="text"
                    placeholder="HDFC0001234"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#000000] border border-white/15 text-sm text-white font-mono uppercase"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting Request…' : 'Submit Withdrawal Request'}
            </button>
          </form>
        </section>

        {/* Withdrawal Requests History */}
        <section className="lg:col-span-7 p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Withdrawal Requests</h2>
          {data && data.withdrawals.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-zinc-400 text-xs">
                    <th className="py-2.5 pr-4 font-medium">Reference</th>
                    <th className="py-2.5 pr-4 font-medium">Amount</th>
                    <th className="py-2.5 pr-4 font-medium">Method</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 pr-4 font-medium">Mode</th>
                    <th className="py-2.5 font-medium">Requested</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] tabular-nums">
                  {data.withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 pr-4 font-mono text-xs text-white">{w.id}</td>
                      <td className="py-3 pr-4 font-semibold text-white">
                        {formatInrFromPaise(w.amountPaise)}
                      </td>
                      <td className="py-3 pr-4 text-[#B8BEC6]">
                        {w.method === 'upi' ? `UPI (${w.upiId})` : `Bank ••••${w.bankAccountLast4}`}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="uppercase text-[11px] font-semibold text-[#FF3B9A]">
                          {w.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#FF3B9A]">
                        {w.payoutMode === 'sandbox_test' ? 'Sandbox' : 'Live'}
                      </td>
                      <td className="py-3 text-zinc-400">{new Date(w.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-zinc-400">
              No withdrawal requests yet. Once your available balance reaches ₹100.00, submit a UPI or Bank Transfer payout request.
            </p>
          )}
        </section>
      </div>

      {/* Immutable Transaction Ledger */}
      <section className="p-6 rounded-2xl bg-[#0D0D0F] border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">Immutable Cash Ledger</h2>
          <span className="text-xs text-zinc-400">Append-only · Server-signed entries</span>
        </div>

        {data && data.ledger.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-medium">Entry Type</th>
                  <th className="py-2.5 pr-4 font-medium">Description</th>
                  <th className="py-2.5 pr-4 font-medium">Amount</th>
                  <th className="py-2.5 pr-4 font-medium">Balance After</th>
                  <th className="py-2.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.ledger.map((entry) => {
                  const credit = entry.amountPaise >= 0;
                  return (
                    <tr key={entry.id}>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                          {credit ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#FF3B9A]" />
                          )}
                          {entry.entryType.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[#B8BEC6]">{entry.description}</td>
                      <td className={`py-3 pr-4 font-semibold ${credit ? 'text-emerald-400' : 'text-[#FF3B9A]'}`}>
                        {credit ? '+' : ''}
                        {formatInrFromPaise(entry.amountPaise)}
                      </td>
                      <td className="py-3 pr-4 text-white">{formatInrFromPaise(entry.balanceAfterPaise)}</td>
                      <td className="py-3 text-zinc-400">{new Date(entry.createdAt).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">
            No ledger entries posted yet. Verified monthly Watch &amp; Earn credits appear here automatically upon monthly Finance publication.
          </p>
        )}
      </section>
    </div>
  );
}

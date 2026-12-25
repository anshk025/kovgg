'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Check, Copy, ExternalLink, LogOut } from 'lucide-react';

interface CreatorOverview {
  creator: {
    id: string;
    slug: string;
    displayName: string;
    avatarUrl: string | null;
    bio: string | null;
    commissionBps: number;
    upiOrBankRef: string;
    email: string;
    shareUrl: string;
    localSharePath: string;
  };
  stats: {
    deliveredCount: number;
    grossPaise: number;
    totalEarnedPaise: number;
    paidOutPaise: number;
    pendingPayoutPaise: number;
    payoutThresholdPaise: number;
  };
  orders: Array<{
    id: string;
    buyerMasked: string;
    productTitle: string;
    vpAmount: number;
    amountPaise: number;
    creatorCutPaise: number;
    status: string;
    createdAt: string;
    deliveredAt: string | null;
  }>;
  payouts: Array<{
    id: string;
    periodStart: string;
    periodEnd: string;
    totalPaise: number;
    status: 'pending' | 'paid';
    transferRef: string | null;
    paidAt: string | null;
  }>;
}

function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(paise / 100));
}

export function CreatorDashboardClient() {
  const [data, setData] = useState<CreatorOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [slug, setSlug] = useState('harsh');
  const [email, setEmail] = useState('harsh@kovagg.in');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tab, setTab] = useState<'orders' | 'payouts'>('orders');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/creator/overview', { cache: 'no-store' });
      if (res.ok) {
        setData((await res.json()) as CreatorOverview);
      } else {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/creator/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, email }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAuthError(err.error || 'Sign-in failed');
        setSubmitting(false);
        return;
      }
      await loadOverview();
    } catch {
      setAuthError('Network error signing in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/creator/session', { method: 'DELETE' });
    setData(null);
  };

  const handleCopyShareUrl = async () => {
    if (!data) return;
    await navigator.clipboard.writeText(data.creator.shareUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1160px] px-4 py-14 sm:px-6">
        <div className="glass-surface h-48 animate-pulse rounded-2xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <motion.form
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onSubmit={handleLogin}
          className="glass-surface rounded-2xl p-6"
        >
          <h1 className="font-display text-2xl font-bold text-[#F4F6FA]">Creator Portal</h1>
          <p className="mt-1.5 text-sm text-[#8B93A7]">
            Sign in with your storefront slug and registered email to track attributed VP sales
            and UPI payouts.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="creator-slug" className="mb-1.5 block text-xs font-medium text-[#F4F6FA]">
                Creator slug
              </label>
              <input
                id="creator-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#07080B] px-3.5 font-mono text-sm text-[#F4F6FA]"
              />
            </div>

            <div>
              <label htmlFor="creator-email" className="mb-1.5 block text-xs font-medium text-[#F4F6FA]">
                Creator email
              </label>
              <input
                id="creator-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#07080B] px-3.5 text-sm text-[#F4F6FA]"
              />
            </div>

            {authError && (
              <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2 text-xs text-[#F4F6FA]">
                {authError}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={submitting}
              whileTap={{ scale: 0.985 }}
              className="min-h-[46px] w-full rounded-xl bg-[#FF4655] px-4 text-sm font-semibold text-white hover:bg-[#FF5C69] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Signing in...' : 'Open Creator Dashboard'}
            </motion.button>
          </div>
        </motion.form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 sm:py-10">
      {/* Header + 1-click copyable link */}
      <div className="glass-surface flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F6FA]">
            {data.creator.displayName} · Creator Ops
          </h1>
          <p className="mt-1 text-xs text-[#8B93A7]">
            Commission rate:{' '}
            <span className="font-mono text-[#F4F6FA]">
              {(data.creator.commissionBps / 100).toFixed(1)}%
            </span>{' '}
            · Payout ref: <span className="font-mono text-[#F4F6FA]">{data.creator.upiOrBankRef}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-xl border border-white/[0.1] bg-[#07080B] pl-3 pr-1.5 py-1">
            <span className="font-mono text-xs text-[#F4F6FA] mr-2">{data.creator.shareUrl}</span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleCopyShareUrl}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#FF4655] px-3 text-xs font-semibold text-white hover:bg-[#FF5C69] cursor-pointer"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedUrl ? 'Copied' : 'Copy'}
            </motion.button>
          </div>

          <Link
            href={data.creator.localSharePath}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-xs font-medium text-[#F4F6FA] hover:bg-white/[0.06]"
          >
            Preview Store
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.08] px-3 text-xs text-[#8B93A7] hover:text-[#F4F6FA] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* Metrics row (max 4 metrics, crisp tabular monospace) */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Attributed GMV</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#F4F6FA] tabular-nums">
            {formatINR(data.stats.grossPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">
            {data.stats.deliveredCount} delivered orders
          </div>
        </div>

        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Pending Commission</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#FF4655] tabular-nums">
            {formatINR(data.stats.pendingPayoutPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">
            Batch threshold {formatINR(data.stats.payoutThresholdPaise)}
          </div>
        </div>

        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Paid Out</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#22C55E] tabular-nums">
            {formatINR(data.stats.paidOutPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">Settled via UPI / IMPS</div>
        </div>

        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Lifetime Earned</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#F4F6FA] tabular-nums">
            {formatINR(data.stats.totalEarnedPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">7-day cookie attribution</div>
        </div>
      </div>

      {/* Tabs with spring layoutId */}
      <div className="mt-8 flex items-center gap-2 border-b border-white/[0.08] pb-3">
        {(['orders', 'payouts'] as const).map((key) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`relative min-h-[38px] rounded-lg px-4 text-sm font-medium transition-colors cursor-pointer ${
                active ? 'text-[#F4F6FA]' : 'text-[#8B93A7] hover:text-[#F4F6FA]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="creator-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg border border-white/[0.1] bg-white/[0.06]"
                />
              )}
              <span className="relative z-10">
                {key === 'orders' ? 'Attributed Orders' : 'Payout History'}
              </span>
            </button>
          );
        })}
      </div>

      {tab === 'orders' ? (
        <div className="glass-surface mt-4 overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.07] text-xs text-[#8B93A7]">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Pack</th>
                <th className="px-4 py-3 font-medium">Buyer</th>
                <th className="px-4 py-3 font-medium">Sale</th>
                <th className="px-4 py-3 font-medium">Your Cut</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {data.orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#8B93A7]">
                    No attributed orders yet. Share {data.creator.shareUrl} to earn commissions.
                  </td>
                </tr>
              ) : (
                data.orders.map((order) => (
                  <tr key={order.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA]">{order.id}</td>
                    <td className="px-4 py-3 text-xs text-[#F4F6FA]">{order.productTitle}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">
                      {order.buyerMasked}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA] tabular-nums">
                      {formatINR(order.amountPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#22C55E] tabular-nums">
                      {formatINR(order.creatorCutPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">{order.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="glass-surface mt-4 overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.07] text-xs text-[#8B93A7]">
              <tr>
                <th className="px-4 py-3 font-medium">Payout ID</th>
                <th className="px-4 py-3 font-medium">Period</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">UTR / Transfer Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {data.payouts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-[#8B93A7]">
                    No payout batches recorded yet. Batches generate once pending balance reaches ₹500.
                  </td>
                </tr>
              ) : (
                data.payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA]">{p.id}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">
                      {new Date(p.periodStart).toLocaleDateString('en-IN')} –{' '}
                      {new Date(p.periodEnd).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA] tabular-nums">
                      {formatINR(p.totalPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <span
                        className={
                          p.status === 'paid' ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">
                      {p.transferRef || 'Pending transfer'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

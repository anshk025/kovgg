'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Send } from 'lucide-react';

interface AdminOverview {
  metrics: {
    gmvPaise: number;
    deliveredCount: number;
    manualReviewCount: number;
    netMarginPaise: number;
    creatorOwedPaise: number;
  };
  supplierBalance: {
    provider: string;
    balancePaise: number;
    currency: string;
    error?: string;
  };
  orders: Array<{
    id: string;
    status: string;
    buyerEmail: string;
    buyerDiscordId: string | null;
    productSku: string;
    productTitle: string;
    creatorSlug: string | null;
    amountPaise: number;
    creatorCutPaise: number;
    pgOrderId: string;
    pgPaymentId: string | null;
    supplierOrderRef: string | null;
    discordDmStatus: string;
    failureReason: string | null;
    createdAt: string;
  }>;
  products: Array<{
    id: string;
    sku: string;
    title: string;
    vpAmount: number;
    retailPaise: number;
    costPaise: number;
    inStock: boolean;
  }>;
  creators: Array<{
    id: string;
    slug: string;
    displayName: string;
    email: string;
    upiOrBankRef: string;
    commissionBps: number;
    isActive: boolean;
    deliveredCount: number;
    grossPaise: number;
    earnedPaise: number;
    paidPaise: number;
    unbatchedPaise: number;
  }>;
  payouts: Array<{
    id: string;
    creatorSlug: string;
    creatorName: string;
    upiOrBankRef: string;
    totalPaise: number;
    status: 'pending' | 'paid';
    transferRef: string | null;
  }>;
  alerts: Array<{
    id: string;
    type: string;
    message: string;
    createdAt: string;
  }>;
}

function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(paise / 100));
}

export function AdminDashboardClient() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [secret, setSecret] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<'orders' | 'catalog' | 'creators'>('orders');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Manual deliver inline input state
  const [deliverCodes, setDeliverCodes] = useState<Record<string, string>>({});
  // Price edit state
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  // UTR input state for payouts
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  // New creator form
  const [newCreator, setNewCreator] = useState({
    slug: '',
    displayName: '',
    email: '',
    upiOrBankRef: '',
    commissionBps: '200',
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as AdminOverview;
        setData(json);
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
    setAuthError(null);
    const res = await fetch('/api/admin/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret }),
    });
    if (!res.ok) {
      setAuthError('Invalid admin secret.');
      return;
    }
    await loadOverview();
  };

  const handleOrderAction = async (
    orderId: string,
    action: 'retry' | 'deliver' | 'refund'
  ) => {
    setBusyId(orderId);
    try {
      const body =
        action === 'deliver'
          ? { code: deliverCodes[orderId] || '' }
          : action === 'refund'
          ? { reason: 'Admin dashboard refund' }
          : undefined;

      const res = await fetch(`/api/admin/orders/${orderId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || `Failed ${action}`);
      } else {
        showToast(`Order ${orderId}: ${action} completed`);
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStock = async (sku: string, inStock: boolean) => {
    setBusyId(sku);
    try {
      await fetch(`/api/admin/products/${encodeURIComponent(sku)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inStock }),
      });
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePrice = async (sku: string) => {
    const rupees = Number(priceEdits[sku]);
    if (!Number.isFinite(rupees) || rupees <= 0) return;
    setBusyId(sku);
    try {
      await fetch(`/api/admin/products/${encodeURIComponent(sku)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retailPaise: Math.round(rupees * 100) }),
      });
      showToast(`Updated ${sku} retail price to ₹${Math.round(rupees)}`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/creators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newCreator,
        commissionBps: Number(newCreator.commissionBps || '200'),
      }),
    });
    if (res.ok) {
      setNewCreator({ slug: '', displayName: '', email: '', upiOrBankRef: '', commissionBps: '200' });
      showToast('Creator created');
      await loadOverview();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Unable to create creator');
    }
  };

  const handleBatchPayouts = async () => {
    const res = await fetch('/api/admin/payouts/batch', { method: 'POST' });
    const json = await res.json().catch(() => ({}));
    showToast(`Generated ${json.createdCount ?? 0} payout batch(es) >= ₹500`);
    await loadOverview();
  };

  const handleMarkPayoutPaid = async (payoutId: string) => {
    const transferRef = utrInputs[payoutId];
    if (!transferRef) {
      showToast('Enter a UTR / transfer reference first');
      return;
    }
    const res = await fetch('/api/admin/payouts/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payoutId, transferRef }),
    });
    if (res.ok) {
      showToast(`Marked payout ${payoutId} as paid`);
      await loadOverview();
    }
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
        <form onSubmit={handleLogin} className="glass-surface rounded-2xl p-6">
          <h1 className="font-display text-2xl font-bold text-[#F4F6FA]">KovaGG Ops Console</h1>
          <p className="mt-1.5 text-sm text-[#8B93A7]">
            Enter <code className="font-mono text-[#F4F6FA]">ADMIN_DASHBOARD_SECRET</code> to
            manage manual reviews, supplier float, catalog stock, and creator payouts.
          </p>
          <div className="mt-5 space-y-4">
            <input
              type="password"
              required
              placeholder="Admin passphrase"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#07080B] px-3.5 text-sm text-[#F4F6FA]"
            />
            {authError && (
              <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#F4F6FA]">
                {authError}
              </div>
            )}
            <motion.button
              type="submit"
              whileTap={{ scale: 0.985 }}
              className="min-h-[46px] w-full rounded-xl bg-[#FF4655] px-4 text-sm font-semibold text-white hover:bg-[#FF5C69] cursor-pointer"
            >
              Unlock Ops Console
            </motion.button>
          </div>
        </form>
      </div>
    );
  }

  const manualReviewOrders = data.orders.filter((o) => o.status === 'manual_review');

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F6FA]">KovaGG Ops Console</h1>
          <p className="mt-0.5 text-xs text-[#8B93A7]">
            Supplier: <span className="font-mono text-[#F4F6FA]">{data.supplierBalance.provider}</span>{' '}
            · Float:{' '}
            <span className="font-mono text-[#22C55E]">
              {formatINR(data.supplierBalance.balancePaise)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-xs font-medium text-[#F4F6FA] hover:bg-white/[0.06] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {toast && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-2.5 text-xs text-[#F4F6FA]">
          <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
          {toast}
        </div>
      )}

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Gross Merchandise Value</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#F4F6FA] tabular-nums">
            {formatINR(data.metrics.gmvPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">
            {data.metrics.deliveredCount} delivered
          </div>
        </div>

        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Net Margin</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#22C55E] tabular-nums">
            {formatINR(data.metrics.netMarginPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">After COGS + creator cut</div>
        </div>

        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Manual Review Queue</div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              data.metrics.manualReviewCount > 0 ? 'text-[#FF4655]' : 'text-[#F4F6FA]'
            }`}
          >
            {data.metrics.manualReviewCount}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">
            {data.alerts.length} unresolved alerts
          </div>
        </div>

        <div className="glass-surface rounded-xl p-4">
          <div className="text-xs text-[#8B93A7]">Creator Commission Owed</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#F4F6FA] tabular-nums">
            {formatINR(data.metrics.creatorOwedPaise)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#8B93A7]">₹500 weekly batch floor</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
        {(['orders', 'catalog', 'creators'] as const).map((key) => {
          const active = tab === key;
          const label =
            key === 'orders'
              ? `Orders & Queue (${manualReviewOrders.length})`
              : key === 'catalog'
              ? 'Catalog & Stock'
              : 'Creators & Payouts';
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
                  layoutId="admin-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg border border-white/[0.1] bg-white/[0.06]"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'orders' && (
        <div className="mt-5 space-y-6">
          {manualReviewOrders.length > 0 && (
            <div className="glass-surface rounded-2xl border-[#FF4655]/30 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F6FA]">
                <AlertTriangle className="h-4 w-4 text-[#FF4655]" />
                Manual Review Queue
              </div>
              <div className="mt-4 space-y-3">
                {manualReviewOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#07080B] p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div>
                      <div className="font-mono text-xs text-[#F4F6FA]">
                        {order.id} · {order.productTitle} · {formatINR(order.amountPaise)}
                      </div>
                      <div className="mt-1 text-xs text-[#8B93A7]">
                        {order.buyerEmail} · Reason: {order.failureReason || 'Supplier failure'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleOrderAction(order.id, 'retry')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-[#F4F6FA] hover:bg-white/[0.08] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry
                      </button>

                      <input
                        type="text"
                        placeholder="Paste VP PIN..."
                        value={deliverCodes[order.id] || ''}
                        onChange={(e) =>
                          setDeliverCodes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        className="min-h-[38px] w-44 rounded-lg border border-white/[0.1] bg-[#0E1117] px-2.5 font-mono text-xs text-[#F4F6FA]"
                      />

                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleOrderAction(order.id, 'deliver')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#22C55E] px-3 text-xs font-semibold text-[#07080B] cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Manual Deliver
                      </button>

                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleOrderAction(order.id, 'refund')}
                        className="inline-flex min-h-[38px] items-center rounded-lg bg-[#FF4655] px-3 text-xs font-semibold text-white cursor-pointer"
                      >
                        Refund
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="glass-surface overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.07] text-xs text-[#8B93A7]">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Pack</th>
                  <th className="px-4 py-3 font-medium">Buyer</th>
                  <th className="px-4 py-3 font-medium">Creator</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">DM</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.orders.map((order) => (
                  <tr key={order.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA]">{order.id}</td>
                    <td className="px-4 py-3 text-xs text-[#F4F6FA]">{order.productTitle}</td>
                    <td className="px-4 py-3 text-xs text-[#8B93A7]">{order.buyerEmail}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">
                      {order.creatorSlug || 'direct'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA] tabular-nums">
                      {formatINR(order.amountPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">
                      {order.discordDmStatus}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA]">{order.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="glass-surface mt-5 overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.07] text-xs text-[#8B93A7]">
              <tr>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Pack</th>
                <th className="px-4 py-3 font-medium">Cost (INR)</th>
                <th className="px-4 py-3 font-medium">Retail (INR)</th>
                <th className="px-4 py-3 font-medium">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {data.products.map((p) => (
                <tr key={p.sku}>
                  <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">{p.sku}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#F4F6FA]">{p.title}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#8B93A7] tabular-nums">
                    {formatINR(p.costPaise)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        defaultValue={Math.round(p.retailPaise / 100)}
                        onChange={(e) =>
                          setPriceEdits((prev) => ({ ...prev, [p.sku]: e.target.value }))
                        }
                        className="min-h-[36px] w-24 rounded-lg border border-white/[0.1] bg-[#07080B] px-2.5 font-mono text-xs text-[#F4F6FA]"
                      />
                      <button
                        type="button"
                        disabled={busyId === p.sku}
                        onClick={() => handleSavePrice(p.sku)}
                        className="min-h-[36px] rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs text-[#F4F6FA] hover:bg-white/[0.08] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={busyId === p.sku}
                      onClick={() => handleToggleStock(p.sku, !p.inStock)}
                      className={`min-h-[36px] rounded-lg px-3 font-mono text-xs font-medium cursor-pointer ${
                        p.inStock
                          ? 'bg-[#22C55E]/15 text-[#22C55E]'
                          : 'bg-[#EF4444]/15 text-[#EF4444]'
                      }`}
                    >
                      {p.inStock ? 'IN STOCK' : 'OUT OF STOCK'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'creators' && (
        <div className="mt-5 space-y-6">
          {/* Weekly Payout Batch Action */}
          <div className="glass-surface flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F4F6FA]">
                Weekly Creator Payout Batches
              </h2>
              <p className="text-xs text-[#8B93A7]">
                Generates pending payout entries for all creators with unbatched balance ≥ ₹500.
              </p>
            </div>
            <button
              type="button"
              onClick={handleBatchPayouts}
              className="min-h-[42px] rounded-xl bg-[#FF4655] px-4 text-xs font-semibold text-white hover:bg-[#FF5C69] cursor-pointer"
            >
              Generate Payout Batches
            </button>
          </div>

          {/* Add creator form */}
          <form onSubmit={handleCreateCreator} className="glass-surface rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-[#F4F6FA]">Add New Creator</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-5">
              <input
                type="text"
                required
                placeholder="slug (e.g. scout)"
                value={newCreator.slug}
                onChange={(e) => setNewCreator((p) => ({ ...p, slug: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#07080B] px-3 font-mono text-xs text-[#F4F6FA]"
              />
              <input
                type="text"
                required
                placeholder="Display Name"
                value={newCreator.displayName}
                onChange={(e) => setNewCreator((p) => ({ ...p, displayName: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#07080B] px-3 text-xs text-[#F4F6FA]"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newCreator.email}
                onChange={(e) => setNewCreator((p) => ({ ...p, email: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#07080B] px-3 text-xs text-[#F4F6FA]"
              />
              <input
                type="text"
                required
                placeholder="UPI ID / Bank Ref"
                value={newCreator.upiOrBankRef}
                onChange={(e) => setNewCreator((p) => ({ ...p, upiOrBankRef: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#07080B] px-3 font-mono text-xs text-[#F4F6FA]"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-semibold text-[#F4F6FA] hover:bg-white/[0.1] cursor-pointer"
              >
                Create Creator
              </button>
            </div>
          </form>

          {/* Payout batches table */}
          {data.payouts.length > 0 && (
            <div className="glass-surface overflow-x-auto rounded-2xl">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/[0.07] text-xs text-[#8B93A7]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Creator</th>
                    <th className="px-4 py-3 font-medium">UPI / Bank</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">UTR / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {data.payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 text-xs text-[#F4F6FA]">
                        {p.creatorName} (<span className="font-mono">{p.creatorSlug}</span>)
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">{p.upiOrBankRef}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA] tabular-nums">
                        {formatINR(p.totalPaise)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA]">{p.status}</td>
                      <td className="px-4 py-3">
                        {p.status === 'paid' ? (
                          <span className="font-mono text-xs text-[#22C55E]">{p.transferRef}</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="UTR ref..."
                              value={utrInputs[p.id] || ''}
                              onChange={(e) =>
                                setUtrInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="min-h-[34px] w-36 rounded-lg border border-white/[0.1] bg-[#07080B] px-2.5 font-mono text-xs text-[#F4F6FA]"
                            />
                            <button
                              type="button"
                              onClick={() => handleMarkPayoutPaid(p.id)}
                              className="min-h-[34px] rounded-lg bg-[#22C55E] px-3 text-xs font-semibold text-[#07080B] cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Creators roster */}
          <div className="glass-surface overflow-x-auto rounded-2xl">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.07] text-xs text-[#8B93A7]">
                <tr>
                  <th className="px-4 py-3 font-medium">Slug</th>
                  <th className="px-4 py-3 font-medium">Creator</th>
                  <th className="px-4 py-3 font-medium">Orders</th>
                  <th className="px-4 py-3 font-medium">Gross</th>
                  <th className="px-4 py-3 font-medium">Unbatched</th>
                  <th className="px-4 py-3 font-medium">UPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.creators.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[#FF4655]">{c.slug}</td>
                    <td className="px-4 py-3 text-xs text-[#F4F6FA]">{c.displayName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">
                      {c.deliveredCount}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#F4F6FA] tabular-nums">
                      {formatINR(c.grossPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#22C55E] tabular-nums">
                      {formatINR(c.unbatchedPaise)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#8B93A7]">{c.upiOrBankRef}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

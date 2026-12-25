'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Mail,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';

interface OrderSnapshot {
  id: string;
  status: 'pending' | 'paid' | 'fulfilling' | 'delivered' | 'manual_review' | 'refunded';
  amountPaise: number;
  buyerEmail: string;
  discordDmStatus: 'skipped' | 'sent' | 'failed_dm_closed';
  failureReason: string | null;
  createdAt: string;
  deliveredAt: string | null;
  product: {
    sku: string;
    title: string;
    vpAmount: number;
    region: string;
  };
  creator: {
    slug: string;
    displayName: string;
  } | null;
  redeemCode: string | null;
}

function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(paise / 100));
}

export function OrderVaultClient({
  orderId,
  token,
  initialOrder,
  initialError,
}: {
  orderId: string;
  token: string;
  initialOrder: OrderSnapshot | null;
  initialError: string | null;
}) {
  const [order, setOrder] = useState<OrderSnapshot | null>(initialOrder);
  const [error, setError] = useState<string | null>(initialError);
  const [copied, setCopied] = useState(false);

  const isTerminal =
    order?.status === 'delivered' ||
    order?.status === 'manual_review' ||
    order?.status === 'refunded';

  useEffect(() => {
    if (!token || isTerminal) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error || 'Unable to load order status');
          return;
        }
        const data = (await res.json()) as { order: OrderSnapshot };
        setOrder(data.order);
      } catch {
        // retry on next tick
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [orderId, token, isTerminal]);

  const handleCopy = async () => {
    if (!order?.redeemCode) return;
    await navigator.clipboard.writeText(order.redeemCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (error || !order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="glass-surface rounded-2xl p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-[#FF4655]" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-bold text-[#F4F6FA]">
            Order Vault Locked
          </h1>
          <p className="mt-2 text-sm text-[#8B93A7]">
            {error || 'Valid signed order token is required to view this redeem code.'}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF4655] px-5 text-sm font-semibold text-white hover:bg-[#FF5C69]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to storefront
          </Link>
        </div>
      </div>
    );
  }

  const stepIndex =
    order.status === 'pending'
      ? 0
      : order.status === 'paid' || order.status === 'fulfilling'
      ? 1
      : 2;

  const steps = [
    { label: 'Payment Verified', active: stepIndex >= 0, done: stepIndex > 0 || order.status === 'delivered' },
    { label: 'Fetching Code', active: stepIndex >= 1, done: order.status === 'delivered' },
    {
      label:
        order.status === 'manual_review'
          ? 'Manual Review'
          : order.status === 'refunded'
          ? 'Refunded'
          : 'Delivered',
      active: stepIndex >= 2,
      done: order.status === 'delivered',
    },
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-5 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B93A7] hover:text-[#F4F6FA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to KovaGG
        </Link>
        <span className="font-mono text-xs text-[#8B93A7]">Order {order.id}</span>
      </div>

      {/* Main Glassmorphic Code Reveal Vault */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="glass-surface rounded-2xl p-6 sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F4F6FA]">
              {order.product.title}
            </h1>
            <p className="mt-1 text-sm text-[#8B93A7]">
              India Region PIN · {formatINR(order.amountPaise)}
              {order.creator ? ` · Supporting ${order.creator.displayName}` : ''}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-medium ${
              order.status === 'delivered'
                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                : order.status === 'manual_review'
                ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                : order.status === 'refunded'
                ? 'bg-[#EF4444]/15 text-[#EF4444]'
                : 'bg-[#FF4655]/15 text-[#FF4655]'
            }`}
          >
            {order.status === 'fulfilling' || order.status === 'pending' || order.status === 'paid' ? (
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            )}
            {order.status.replace('_', ' ')}
          </span>
        </div>

        {/* Live Animated Glass Timeline */}
        <div className="mt-6 grid grid-cols-3 gap-2.5">
          {steps.map((s, idx) => (
            <div
              key={s.label}
              className={`rounded-xl border px-3 py-2.5 transition-colors duration-200 ${
                s.done
                  ? 'border-[#22C55E]/35 bg-[#22C55E]/10'
                  : s.active
                  ? 'border-[#FF4655]/40 bg-[#FF4655]/10'
                  : 'border-white/[0.06] bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                    s.done
                      ? 'bg-[#22C55E] text-[#07080B]'
                      : s.active
                      ? 'bg-[#FF4655] text-white'
                      : 'bg-white/[0.08] text-[#8B93A7]'
                  }`}
                >
                  {s.done ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
                </span>
                <span className="text-xs font-medium text-[#F4F6FA]">{s.label}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Code Reveal Vault Box */}
        <div className="mt-6 rounded-2xl border border-white/[0.1] bg-[#07080B] p-5">
          <div className="flex items-center justify-between text-xs text-[#8B93A7]">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-[#FF4655]" aria-hidden="true" />
              Valorant Redeem PIN (AES-256 Vault)
            </span>
            {order.status === 'delivered' && (
              <span className="font-mono text-[#22C55E]">Unsealed</span>
            )}
          </div>

          <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <AnimatePresence mode="wait">
              {order.status === 'delivered' && order.redeemCode ? (
                <motion.div
                  key="revealed"
                  initial={{ opacity: 0.45, filter: 'blur(12px)', scale: 0.98 }}
                  animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0E1117] px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.12em] text-[#F4F6FA] sm:text-left"
                >
                  {order.redeemCode}
                </motion.div>
              ) : order.status === 'manual_review' ? (
                <motion.div
                  key="manual-review"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="w-full rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-4 text-sm text-[#F4F6FA]"
                >
                  Payment is confirmed, and our team in <code className="font-mono">#kovagg-ops</code>{' '}
                  has been alerted to issue your pin manually. You will receive it via email &amp; Discord
                  shortly.
                </motion.div>
              ) : order.status === 'refunded' ? (
                <motion.div
                  key="refunded"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="w-full rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 text-sm text-[#F4F6FA]"
                >
                  This order has been refunded to your original UPI / payment source.
                </motion.div>
              ) : (
                <motion.div
                  key="sealed"
                  initial={{ opacity: 0.5 }}
                  animate={{ opacity: 1 }}
                  className="w-full select-none rounded-xl border border-white/[0.06] bg-[#0E1117] px-4 py-3 text-center font-mono text-lg tracking-[0.16em] text-[#8B93A7] blur-[7px]"
                >
                  RA-IN-XXXX-XXXX-XXXX
                </motion.div>
              )}
            </AnimatePresence>

            {order.status === 'delivered' && order.redeemCode && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleCopy}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#FF4655] px-5 text-sm font-semibold text-white hover:bg-[#FF5C69] cursor-pointer w-full sm:w-auto"
              >
                <AnimatePresence mode="wait">
                  {copied ? (
                    <motion.span
                      key="copied"
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.7, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                      className="flex items-center gap-1.5"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Copied
                    </motion.span>
                  ) : (
                    <motion.span
                      key="copy"
                      initial={{ scale: 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.85, opacity: 0 }}
                      className="flex items-center gap-1.5"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy PIN
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            )}
          </div>
        </div>

        {/* Delivery Receipts Summary */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-xs">
            <Mail className="h-4 w-4 shrink-0 text-[#8B93A7]" aria-hidden="true" />
            <div>
              <div className="font-medium text-[#F4F6FA]">Email receipt</div>
              <div className="text-[#8B93A7]">{order.buyerEmail}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-xs">
            <MessageSquare className="h-4 w-4 shrink-0 text-[#8B93A7]" aria-hidden="true" />
            <div>
              <div className="font-medium text-[#F4F6FA]">Discord DM delivery</div>
              <div className="text-[#8B93A7]">
                {order.discordDmStatus === 'sent'
                  ? 'Delivered to your Discord DM'
                  : order.discordDmStatus === 'failed_dm_closed'
                  ? 'DMs disabled — emailed backup instead'
                  : 'Use /link in Discord for DM drops'}
              </div>
            </div>
          </div>
        </div>

        {/* Sequential 3-step Riot Client redemption guide */}
        <div className="mt-6 border-t border-white/[0.07] pt-5">
          <h2 className="text-xs font-semibold text-[#F4F6FA]">
            How to redeem inside Valorant
          </h2>
          <ol className="mt-2.5 grid grid-cols-1 gap-2.5 text-xs text-[#8B93A7] sm:grid-cols-3">
            <li className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <span className="font-mono text-[#FF4655]">1.</span> Launch Valorant and click the VP
              icon in the top-right store bar.
            </li>
            <li className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <span className="font-mono text-[#FF4655]">2.</span> Choose{' '}
              <strong className="text-[#F4F6FA]">Prepaid Cards &amp; Codes</strong>.
            </li>
            <li className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <span className="font-mono text-[#FF4655]">3.</span> Paste your PIN above and press{' '}
              <strong className="text-[#F4F6FA]">Submit</strong>.
            </li>
          </ol>
        </div>
      </motion.section>
    </div>
  );
}

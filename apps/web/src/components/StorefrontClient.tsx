'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Script from 'next/script';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Lock,
  Mail,
  MessageSquare,
  QrCode,
  Smartphone,
  Zap,
} from 'lucide-react';

export interface StorefrontProduct {
  id: string;
  sku: string;
  title: string;
  vpAmount: number;
  region: string;
  retailPaise: number;
  inStock: boolean;
}

export interface StorefrontCreator {
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  commissionBps: number;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(paise / 100));
}

function GlassPackCard({
  product,
  selected,
  onSelect,
  index,
}: {
  product: StorefrontProduct;
  selected: boolean;
  onSelect: () => void;
  index: number;
}) {
  const sheenRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (sheenRef.current) {
      sheenRef.current.style.transform = `translate3d(${x - 120}px, ${y - 120}px, 0)`;
      sheenRef.current.style.opacity = '1';
    }
  };

  const handleMouseLeave = () => {
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const perVp = (product.retailPaise / 100 / product.vpAmount).toFixed(2);

  return (
    <motion.button
      type="button"
      disabled={!product.inStock}
      onClick={onSelect}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.21,
        delay: index * 0.04,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileTap={product.inStock ? { scale: 0.985 } : undefined}
      aria-pressed={selected}
      className={`group relative flex min-h-[124px] w-full flex-col justify-between overflow-hidden rounded-xl p-4 text-left transition-colors duration-150 ${
        product.inStock ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
      } ${
        selected
          ? 'border border-[#FF4655]/60 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_12px_36px_-16px_rgba(255,70,85,0.28)]'
          : 'glass-surface hover:bg-white/[0.05]'
      }`}
    >
      {/* Pointer-tracked GPU specular sheen (transform + opacity only) */}
      <div
        ref={sheenRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[240px] w-[240px] rounded-full opacity-0 transition-opacity duration-200"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.11) 0%, rgba(255,255,255,0) 68%)',
          willChange: 'transform, opacity',
        }}
      />

      {/* Spring-physics active selection pill */}
      {selected && (
        <motion.div
          layoutId="active-pack-pill"
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="pointer-events-none absolute right-3 top-3 flex items-center gap-1 rounded-md bg-[#FF4655] px-2 py-0.5 text-[11px] font-semibold text-white"
        >
          <Check className="h-3 w-3" aria-hidden="true" />
          Selected
        </motion.div>
      )}

      <div className="relative z-10 flex items-baseline gap-2 pr-20">
        <span className="font-mono text-2xl font-bold tracking-tight text-[#F4F6FA] tabular-nums">
          {new Intl.NumberFormat('en-IN').format(product.vpAmount)}
        </span>
        <span className="font-mono text-xs font-semibold text-[#8B93A7]">VP</span>
      </div>

      <div className="relative z-10 mt-5 flex items-end justify-between gap-2">
        <div>
          <div className="font-mono text-lg font-semibold text-[#F4F6FA] tabular-nums">
            {formatINR(product.retailPaise)}
          </div>
          <div className="font-mono text-[11px] text-[#8B93A7] tabular-nums">
            ₹{perVp} / VP · India PIN
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] ${
            product.inStock
              ? 'bg-white/[0.04] text-[#8B93A7]'
              : 'bg-[#EF4444]/15 text-[#EF4444]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              product.inStock ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
            }`}
            aria-hidden="true"
          />
          {product.inStock ? 'In stock' : 'Sold out'}
        </span>
      </div>
    </motion.button>
  );
}

export function StorefrontClient({
  products,
  creator,
}: {
  products: StorefrontProduct[];
  creator: StorefrontCreator | null;
}) {
  const router = useRouter();
  const firstAvailable = useMemo(
    () => products.find((p) => p.inStock)?.sku ?? products[0]?.sku ?? '',
    [products]
  );

  const [selectedSku, setSelectedSku] = useState<string>(firstAvailable);
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerDiscordId, setBuyerDiscordId] = useState('');
  const [showDiscordInput, setShowDiscordInput] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sandbox UPI drawer state (used when Razorpay is in mock mode)
  const [sandboxSession, setSandboxSession] = useState<{
    orderId: string;
    viewToken: string;
    pgOrderId: string;
    amountPaise: number;
    productTitle: string;
  } | null>(null);
  const [payingMock, setPayingMock] = useState(false);

  const activeProduct = products.find((p) => p.sku === selectedSku) ?? products[0];

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !activeProduct.inStock) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: activeProduct.sku,
          buyerEmail,
          buyerDiscordId: buyerDiscordId.trim(),
          creatorSlug: creator?.slug ?? null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to start checkout. Please try again.');
        setLoading(false);
        return;
      }

      if (data.razorpayMode === 'live' && typeof window !== 'undefined' && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: data.razorpayKeyId,
          amount: data.amountPaise,
          currency: 'INR',
          name: 'KovaGG',
          description: data.productTitle,
          order_id: data.pgOrderId,
          prefill: { email: buyerEmail },
          theme: { color: '#FF4655' },
          handler: () => {
            router.push(`/orders/${data.orderId}?token=${encodeURIComponent(data.viewToken)}`);
          },
          modal: {
            ondismiss: () => setLoading(false),
          },
        });
        rzp.open();
        return;
      }

      // Sandbox UPI Checkout modal
      setSandboxSession({
        orderId: data.orderId,
        viewToken: data.viewToken,
        pgOrderId: data.pgOrderId,
        amountPaise: data.amountPaise,
        productTitle: data.productTitle,
      });
      setLoading(false);
    } catch {
      setError('Network error starting UPI checkout.');
      setLoading(false);
    }
  };

  const handleConfirmSandboxUpi = async () => {
    if (!sandboxSession) return;
    setPayingMock(true);
    setError(null);

    try {
      const res = await fetch('/api/checkout/mock-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: sandboxSession.orderId,
          viewToken: sandboxSession.viewToken,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || 'Payment verification failed');
        setPayingMock(false);
        return;
      }

      router.push(
        `/orders/${sandboxSession.orderId}?token=${encodeURIComponent(sandboxSession.viewToken)}`
      );
    } catch {
      setError('Could not complete sandbox UPI confirmation.');
      setPayingMock(false);
    }
  };

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 sm:py-12">
        {/* Creator attribution header when visiting <slug>.kovagg.in or /c/<slug> */}
        {creator && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="glass-surface mb-8 flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-4">
              {creator.avatarUrl ? (
                <img
                  src={creator.avatarUrl}
                  alt={creator.displayName}
                  className="h-14 w-14 rounded-xl border border-white/[0.1] bg-[#0E1117] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#0E1117] font-display text-xl font-bold text-[#F4F6FA]">
                  {creator.displayName.slice(0, 1)}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-[#F4F6FA]">
                    {creator.displayName}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FF4655]/30 bg-[#FF4655]/10 px-2 py-0.5 text-xs font-medium text-[#F4F6FA]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF4655]" aria-hidden="true" />
                    Supporting {creator.displayName}
                  </span>
                </div>
                {creator.bio && (
                  <p className="mt-1 max-w-2xl text-sm text-[#8B93A7]">{creator.bio}</p>
                )}
              </div>
            </div>
            <div className="font-mono text-xs text-[#8B93A7] shrink-0">
              {(creator.commissionBps / 100).toFixed(1)}% creator cut included
            </div>
          </motion.section>
        )}

        {/* 1-to-3 Hierarchy: 1 focal purchase workflow (Pack Selection + UPI Checkout) */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left column: Hero headline + India VP pack selector */}
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="mb-6"
            >
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F6FA] sm:text-4xl">
                India Valorant Points, delivered in seconds.
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#8B93A7] sm:text-base">
                Pick an IN region pack below, pay via Razorpay UPI, and unseal your encrypted
                redeem pin on-screen, by email, and in Discord DM.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {products.map((product, idx) => (
                <GlassPackCard
                  key={product.sku}
                  product={product}
                  selected={activeProduct?.sku === product.sku}
                  onSelect={() => setSelectedSku(product.sku)}
                  index={idx}
                />
              ))}
            </div>
          </div>

          {/* Right column: Mobile-first sticky glass checkout panel */}
          <motion.aside
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 lg:sticky lg:top-24"
          >
            <form
              onSubmit={handleCheckout}
              className="glass-surface rounded-2xl p-5 sm:p-6"
            >
              <div className="flex items-center justify-between border-b border-white/[0.07] pb-4">
                <div>
                  <div className="text-xs font-medium text-[#8B93A7]">Selected pack</div>
                  <div className="mt-0.5 font-display text-lg font-bold text-[#F4F6FA]">
                    {activeProduct?.title}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold text-[#F4F6FA] tabular-nums">
                    {activeProduct ? formatINR(activeProduct.retailPaise) : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#8B93A7]">INR · Zero extra fee</div>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="buyer-email"
                    className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-[#F4F6FA]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#8B93A7]" aria-hidden="true" />
                    Delivery email
                  </label>
                  <input
                    id="buyer-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@domain.in"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#07080B]/80 px-3.5 text-sm text-[#F4F6FA] placeholder-[#555D70] transition-colors focus:border-[#FF4655]"
                  />
                  <p className="mt-1.5 text-xs text-[#8B93A7]">
                    Permanent code receipt sent here via Resend.
                  </p>
                </div>

                <div>
                  {!showDiscordInput ? (
                    <button
                      type="button"
                      onClick={() => setShowDiscordInput(true)}
                      className="inline-flex min-h-[40px] w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 text-xs font-medium text-[#F4F6FA] hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <MessageSquare className="h-3.5 w-3.5 text-[#FF4655]" aria-hidden="true" />
                        Connect Discord for instant DM delivery
                      </span>
                      <span className="text-[#8B93A7]">Optional</span>
                    </button>
                  ) : (
                    <div>
                      <label
                        htmlFor="buyer-discord"
                        className="mb-1.5 flex items-center justify-between text-sm font-medium text-[#F4F6FA]"
                      >
                        <span className="flex items-center gap-1.5">
                          <MessageSquare
                            className="h-3.5 w-3.5 text-[#8B93A7]"
                            aria-hidden="true"
                          />
                          Discord User ID
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowDiscordInput(false);
                            setBuyerDiscordId('');
                          }}
                          className="text-xs text-[#8B93A7] hover:text-[#F4F6FA] cursor-pointer"
                        >
                          Hide
                        </button>
                      </label>
                      <input
                        id="buyer-discord"
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 982341209381209381 (or use /link in Discord)"
                        value={buyerDiscordId}
                        onChange={(e) => setBuyerDiscordId(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#07080B]/80 px-3.5 font-mono text-xs text-[#F4F6FA] placeholder-[#555D70] transition-colors focus:border-[#FF4655]"
                      />
                    </div>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[#F4F6FA]"
                  >
                    {error}
                  </div>
                )}

                <motion.button
                  type="submit"
                  disabled={loading || !activeProduct?.inStock}
                  whileTap={{ scale: 0.985 }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF4655] px-5 text-sm font-semibold text-white shadow-[0_10px_28px_-10px_rgba(255,70,85,0.65)] transition-colors duration-150 hover:bg-[#FF5C69] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Preparing Razorpay UPI...
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4" aria-hidden="true" />
                      Pay {activeProduct ? formatINR(activeProduct.retailPaise) : ''} with UPI
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </motion.button>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3.5 text-[11px] text-[#8B93A7]">
                <span className="flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  GPay · PhonePe · Paytm · Cards
                </span>
                <span className="flex items-center gap-1">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Webhook-verified
                </span>
              </div>
            </form>
          </motion.aside>
        </div>
      </div>

      {/* Sandbox Razorpay UPI Simulation Drawer (when RAZORPAY_KEY_ID is not configured) */}
      <AnimatePresence>
        {sandboxSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="glass-carbon w-full max-w-md rounded-2xl p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FF4655]/15 px-2 py-0.5 font-mono text-[11px] text-[#FF4655]">
                    Razorpay Sandbox Mode
                  </span>
                  <h3 className="mt-2 font-display text-xl font-bold text-[#F4F6FA]">
                    Complete UPI payment
                  </h3>
                </div>
                <div className="font-mono text-xl font-bold text-[#F4F6FA] tabular-nums">
                  {formatINR(sandboxSession.amountPaise)}
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#07080B] p-4">
                <div className="flex items-center justify-between text-xs text-[#8B93A7]">
                  <span>{sandboxSession.productTitle}</span>
                  <span className="font-mono">{sandboxSession.pgOrderId}</span>
                </div>
                <div className="mt-4 flex items-center justify-center rounded-lg border border-dashed border-white/[0.12] bg-white/[0.02] py-6">
                  <div className="flex flex-col items-center gap-2 text-center">
                    <QrCode className="h-14 w-14 text-[#F4F6FA]" aria-hidden="true" />
                    <span className="font-mono text-[11px] text-[#8B93A7]">
                      UPI QR · GPay / PhonePe / Paytm
                    </span>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#8B93A7]">
                Confirming sends a cryptographically signed <code className="text-[#F4F6FA]">payment.captured</code>{' '}
                webhook to fulfill your VP code and unlock the Order Vault.
              </p>

              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  disabled={payingMock}
                  onClick={() => setSandboxSession(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 text-sm font-medium text-[#8B93A7] hover:text-[#F4F6FA] cursor-pointer"
                >
                  Cancel
                </button>
                <motion.button
                  type="button"
                  disabled={payingMock}
                  whileTap={{ scale: 0.985 }}
                  onClick={handleConfirmSandboxUpi}
                  className="min-h-[44px] flex-[2] rounded-xl bg-[#FF4655] px-4 text-sm font-semibold text-white hover:bg-[#FF5C69] disabled:opacity-50 cursor-pointer"
                >
                  {payingMock ? 'Verifying webhook...' : 'Simulate UPI Success'}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

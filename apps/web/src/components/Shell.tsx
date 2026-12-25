'use client';

import React from 'react';
import Link from 'next/link';
import { MotionConfig } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';

export function KovaMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M4 4H10.5L8.2 12L14.8 4H20.5L12.6 12.4L20 20H14.2L8.2 13.5V20H4V4Z"
        fill="#F4F6FA"
      />
      <rect x="16.5" y="16.5" width="3.5" height="3.5" fill="#FF4655" />
    </svg>
  );
}

export function Shell({
  children,
  creatorBanner,
}: {
  children: React.ReactNode;
  creatorBanner?: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen flex flex-col bg-[#07080B] text-[#F4F6FA]">
        {/* Subtle 2.5% tactile noise texture overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-[0.025]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          }}
        />

        {/* Restrained focal crimson ambient light at top edge only */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 h-[340px] z-0"
          style={{
            background:
              'radial-gradient(62% 100% at 50% 0%, rgba(255, 70, 85, 0.08) 0%, rgba(7, 8, 11, 0) 100%)',
          }}
        />

        <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#07080B]/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between px-4 sm:px-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-[#F4F6FA] hover:opacity-90 transition-opacity duration-150"
            >
              <KovaMark />
              <span className="font-display text-lg font-bold tracking-tight">KovaGG</span>
              <span className="hidden sm:inline-flex items-center rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-[#8B93A7]">
                IN · UPI
              </span>
            </Link>

            <nav className="flex items-center gap-2 sm:gap-3">
              <Link
                href="/c/harsh"
                className="inline-flex min-h-[38px] items-center rounded-lg px-3 text-sm font-medium text-[#8B93A7] hover:bg-white/[0.04] hover:text-[#F4F6FA] transition-colors duration-150"
              >
                Creators
              </Link>
              <Link
                href="/creator"
                className="inline-flex min-h-[38px] items-center rounded-lg px-3 text-sm font-medium text-[#8B93A7] hover:bg-white/[0.04] hover:text-[#F4F6FA] transition-colors duration-150"
              >
                Creator Portal
              </Link>
              <Link
                href="/admin"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm font-medium text-[#F4F6FA] hover:bg-white/[0.06] transition-colors duration-150"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#FF4655]" aria-hidden="true" />
                Ops
              </Link>
            </nav>
          </div>
          {creatorBanner}
        </header>

        <main className="relative z-10 flex-1">{children}</main>

        <footer className="relative z-10 border-t border-white/[0.06] bg-[#07080B]">
          <div className="mx-auto flex max-w-[1160px] flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-2.5 text-xs text-[#8B93A7]">
              <span className="inline-block h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
              <span>Razorpay UPI Verified · AES-256 Encrypted Code Vault</span>
            </div>
            <p className="text-xs text-[#8B93A7]">
              Independent digital gift-card retailer. Not affiliated with Riot Games.
            </p>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

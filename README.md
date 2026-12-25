# KovaGG (`kovagg.in`)

Instant Indian Valorant Points (VP) storefront, wildcard creator storefronts (`<creator>.kovagg.in`), encrypted Order Vault, and integrated `discord.js` v14 ops & DM delivery bot.

## Workspace Layout

- `apps/web` — Next.js App Router storefront, subdomain/cookie attribution middleware, Razorpay UPI checkout & HMAC-SHA256 webhook fulfillment, Order Vault (`/orders/[id]`), `/creator`, and `/admin` dashboards.
- `apps/bot` — Discord.js v14 bot service with slash commands (`/stock`, `/link`, `/verify`, `/order`, `/support`, `/admin-*`), instant DM delivery worker, `#kovagg-ops` interactive Retry/Refund buttons, and authenticated internal HTTP event bridge.
- `packages/db` — Prisma schema (`creators`, `products`, `discord_links`, `orders`, `creator_payouts`, `admin_alerts`) and seed script.
- `packages/core` — AES-256-GCM code encryption, signed order tokens, Razorpay API/webhook helpers, pluggable `SupplierProvider` (`MockSandboxProvider`, `ReloadlyProvider`, `CaspoProvider`, `BambooProvider`), Resend email templates, and transactional fulfillment engine.

## Quick Start

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and push database schema + seed:
   ```bash
   pnpm install
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```
3. Register Discord slash commands (when `DISCORD_BOT_TOKEN` & `DISCORD_CLIENT_ID` are set):
   ```bash
   pnpm bot:register
   ```
4. Run web + bot together:
   ```bash
   pnpm dev
   ```
   - Main storefront: `http://localhost:3000`
   - Creator storefront: `http://localhost:3000/c/harsh` or `http://harsh.localhost:3000`
   - Creator portal: `http://localhost:3000/creator`
   - Admin ops console: `http://localhost:3000/admin`
5. Run the end-to-end fulfillment & idempotency suite:
   ```bash
   pnpm test:e2e
   ```

> Independent digital gift-card retailer. Not affiliated with Riot Games.

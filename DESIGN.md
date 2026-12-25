# KovaGG (`kovagg.in`) — Design System & Art Direction (`DESIGN.md`)

> Synthesized from `ui-ux-pro-max`, `design-taste-frontend`, and `frontend-design` principles, constrained strictly to KovaGG's Obsidian-Carbon-Crimson visual specification and Anti-Slop rules.

---

## 1. Visual Thesis & Hierarchy
KovaGG is an independent Indian Valorant Points instant-delivery storefront and creator-storefront network. It should feel like a precision esports hardware utility — matte obsidian surfaces, razor-sharp hairlines, frosted dark glass vaults, and instant tactile feedback — never a generic SaaS template or neon-purple gaming site.

- **1-to-3 Viewport Hierarchy:** Every viewport section contains **1 dominant focal action** (e.g., pack selection + UPI checkout, or the Vault Code Reveal) and at most **3 secondary supporting elements**.
- **Plain, Active Language:** Sentence case for headings and controls. Specific labels (`Pay ₹435 with UPI`, `Copy VP code`, `Link Discord`) instead of marketing filler.
- **Brand Hygiene:** Zero Riot Games logos or official affiliation claims. Every page footer includes: *"Independent digital gift-card retailer. Not affiliated with Riot Games."*

---

## 2. Color Tokens (CSS Custom Properties)

| Token | Hex / Value | Usage |
|---|---|---|
| `--bg-canvas` | `#07080B` | Primary obsidian matte viewport background |
| `--bg-carbon` | `#0E1117` | Elevated carbon panels, drawers, sticky bars, tables |
| `--bg-carbon-hover` | `#141821` | Subtle hover state for elevated carbon controls |
| `--ink-primary` | `#F4F6FA` | High-contrast ivory primary text & headings (~18.5:1 on `#07080B`) |
| `--ink-muted` | `#8B93A7` | Secondary slate metadata, captions, timestamps (~6.7:1 on `#07080B`) |
| `--ink-subtle` | `#555D70` | Hairline placeholders, disabled copy |
| `--accent-crimson` | `#FF4655` | Single tactical crimson accent — reserved strictly for primary CTAs, active selection indicators, live status marks, and `:focus-visible` rings |
| `--accent-crimson-hover` | `#FF5C69` | Primary CTA hover |
| `--accent-crimson-glow` | `rgba(255, 70, 85, 0.16)` | Restrained focal backlight behind active pack/CTA only |
| `--status-delivered` | `#22C55E` | Confirmed code delivery / healthy float |
| `--status-warning` | `#F59E0B` | Manual review / low float warning |
| `--status-error` | `#EF4444` | Failed / refunded / validation error |
| `--glass-bg` | `rgba(255, 255, 255, 0.035)` | Frosted dark-glass card fill (`bg-white/[0.035]`) |
| `--glass-border` | `rgba(255, 255, 255, 0.08)` | 1px dark-glass perimeter (`border-white/[0.08]`) |
| `--glass-specular` | `inset 0 1px 0 rgba(255, 255, 255, 0.10)` | Top-edge specular catchlight |

---

## 3. Typography System

Loaded via `next/font/google` in `apps/web/src/app/layout.tsx`:

| Role | Font Family | Weights | Tracking & Leading | Usage |
|---|---|---|---|---|
| **Display** | `Space Grotesk` | `600`, `700` | `-0.025em`, `1.08` | Hero headline, creator storefront title, section headers |
| **UI / Body** | `Plus Jakarta Sans` | `400`, `500`, `600`, `700` | `-0.01em`, `1.5` | Forms, labels, body copy, status descriptions, buttons |
| **Data / Codes** | `JetBrains Mono` | `500`, `600`, `700` | `0em` (`tabular-nums`) | INR prices (`₹435`), VP amounts (`475 VP`), Order IDs, VP redeem codes, UTRs |

---

## 4. Frosted Glass Surface Recipe

Every elevated card uses a disciplined dark-glass surface — never milky white, over-blurred, or rainbow-bordered:

```css
.glass-surface {
  background-color: rgba(255, 255, 255, 0.035);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), 0 16px 40px -20px rgba(0, 0, 0, 0.75);
}
```

Overlay a 2.5% opacity SVG fractal-noise layer (`pointer-events: none`) on the canvas for tactile matte grain.

---

## 5. Spacing & Layout Scale

- **Container:** Max width `1160px` (`max-w-[1160px] mx-auto px-4 sm:px-6`).
- **Base Grid:** `4px` / `8px` multiples (`16px` card padding mobile, `20px–24px` desktop; `12px–16px` gaps).
- **Touch Targets:** Minimum `44px × 44px` for all clickable buttons, pack tiles, and copy controls.
- **Border Radius Hierarchy:**
  - Outer shell / Vault modal: `16px` (`rounded-2xl`)
  - Pack cards / Input wells: `12px` (`rounded-xl`)
  - Buttons / Status pills / Code chips: `8px` (`rounded-lg`)

---

## 6. Motion Curves & GPU-Composited Glass Physics

All motion uses `transform` and `opacity` only (60fps, zero layout thrash) and honors `prefers-reduced-motion`:

- **Staggered Viewport Reveal:** `duration: 0.22` (`220ms`), `ease: [0.22, 1, 0.36, 1]` (crisp decelerating curve, never `400ms+` `ease-in`), stagger `0.04s`.
- **Spring Active Selection Pill (`layoutId`):** `{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }` for switching VP packs and dashboard tabs.
- **Tactile Press:** `whileTap={{ scale: 0.985 }}` on primary CTAs and pack cards.
- **Pointer-Tracked Specular Sheen:** Radial gradient spotlight positioned via CSS `--mx`/`--my` transform/opacity layer (`opacity: 0` at rest, `0.09` on hover).
- **Code Reveal Vault (`/orders/[id]`):** Transitions smoothly from blurred ciphertext mask (`filter: blur(12px)`, `opacity: 0.45`) to crisp `JetBrains Mono` plaintext (`filter: blur(0px)`, `opacity: 1`, `220ms`) upon webhook delivery confirmation, paired with instant copy + spring checkmark swap.

---

## 7. Interactive State Matrix (Mandatory on Every Control)

1. **`:focus-visible`:** `outline: 2px solid #FF4655; outline-offset: 2px;` on every button, link, pack card, and input.
2. **`:active`:** Subtle scale/ink depression (`scale(0.985)`).
3. **Loading:** Inline spinner + disabled pointer + preserved button width (no layout shift).
4. **Disabled:** `opacity-45 cursor-not-allowed`, explicit out-of-stock or validation indicator.

---

## 8. Anti-Slop Blocklist (Strictly Enforced)

- **NO** purple/pink/blue neon AI gradients, glowing blobs, or generic SaaS hero device mockups.
- **NO** default Inter-everywhere typography, emoji icons (use crisp `lucide-react` or custom geometric SVGs), vanity stat counters ("10,000+ gamers trust us"), or 3×3 bento feature grids.
- **NO** sluggish `400ms+` `ease-in` transitions, decorative `01 / 02 / 03` step numbering on non-sequential content, or tracked ALL-CAPS eyebrow labels above every heading.

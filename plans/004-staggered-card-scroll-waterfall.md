# 004 — Staggered Card Scroll Waterfall for Landing Sections

- **Status**: TODO
- **Commit**: 718f239
- **Severity**: MEDIUM
- **Category**: Cohesion & tokens / Missed opportunities
- **Estimated scope**: 1 file (`static/css/style.css`)

## Problem

When the user scrolls down the landing page, entire sections (like the 3 "How It Works" step cards, the 4 "Popular Use Cases" cards, or the 3 "Why Choose Us" cards) animate as one big monolithic block (`static/css/style.css:577-586`).
All cards in a row slide up together at the exact same millisecond. This feels robotic and misses an opportunity to guide the user's eye across the features with an Apple-style micro-stagger.

```css
/* static/css/style.css:577 — current */
.content-block {
  padding: 72px 0;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
  opacity: 0;
  transform: translateY(24px);
  transition: opacity 0.6s var(--spring-easing), transform 0.6s var(--spring-easing);
}
.content-block.in-view {
  opacity: 1;
  transform: translateY(0);
}
```

## Target

Keep the section header smooth, and introduce a 50ms CSS sibling stagger to child grid cards when `.in-view` is applied:
- Card 1: enters at `0ms` delay
- Card 2: enters at `50ms` delay
- Card 3: enters at `100ms` delay
- Card 4: enters at `150ms` delay
Duration is `320ms` per card using `var(--spring-easing)` from `translateY(16px)` and `opacity: 0` to `translateY(0)` and `opacity: 1`.

```css
/* target */
.content-block .grid-container > .col {
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 320ms var(--spring-easing), transform 320ms var(--spring-easing);
}

.content-block.in-view .grid-container > .col:nth-child(1) { transition-delay: 40ms; opacity: 1; transform: translateY(0); }
.content-block.in-view .grid-container > .col:nth-child(2) { transition-delay: 90ms; opacity: 1; transform: translateY(0); }
.content-block.in-view .grid-container > .col:nth-child(3) { transition-delay: 140ms; opacity: 1; transform: translateY(0); }
.content-block.in-view .grid-container > .col:nth-child(4) { transition-delay: 190ms; opacity: 1; transform: translateY(0); }

/* Card interactive hover refinement */
.step-card, .case-card, .choice-card, .security-card {
  transition: transform 220ms var(--spring-easing), box-shadow 220ms var(--spring-easing), border-color 220ms ease;
}
.step-card:active, .case-card:active, .choice-card:active, .security-card:active {
  transform: scale(0.98);
}
```

## Repo conventions to follow

- Uses existing token `--spring-easing: cubic-bezier(0.16, 1, 0.3, 1);`
- Preserves `prefers-reduced-motion` override.

## Steps

1. In `static/css/style.css`:
   - Add `.grid-container > .col` initial hidden transform state.
   - Add the cascading nth-child delays when `.content-block.in-view` is present.
   - Add tactile `:active` scale (`scale(0.98)`) for touch and click feedback on cards.

## Boundaries

- Do NOT increase stagger delay beyond 50ms (delays > 80ms make users wait).
- Do NOT alter grid layout or column widths.

## Verification

- **Feel check**:
  - Scroll down the page at regular reading speed.
  - Cards should cascade smoothly into place from left to right like a fluid deck.
  - Cards never delay reading or block clicks.
- **Done when**: Landing sections feel alive, directional, and cohesive.


# 003 — Hardware-Accelerated Dynamic Height Accordion FAQ

- **Status**: TODO
- **Commit**: 718f239
- **Severity**: MEDIUM
- **Category**: Easing & duration / Performance
- **Estimated scope**: 1 file (`static/css/style.css`)

## Problem

The FAQ accordion uses hardcoded `max-height: 240px` animation (`static/css/style.css:695`).
Because different questions have vastly different answer lengths (from 1 line to 4 lines), animating to an arbitrary fixed `max-height` produces uneven velocity:
- Short answers appear abruptly because the animation reaches the text's actual height in a fraction of the duration, then animates invisible empty space.
- Long answers risk clipping if they exceed 240px on mobile screens.
- Rotating arrow uses linear/basic transition with no spring settle.

```css
/* static/css/style.css:685 — current */
.faq-answer {
  max-height: 0;
  overflow: hidden;
  transition: max-height 0.4s var(--spring-easing);
  background: transparent;
}
.faq-item.active .faq-answer {
  max-height: 240px;
}
```

## Target

CSS Grid `grid-template-rows` interpolation (`0fr` to `1fr`):
This animates the exact natural content height dynamically on the compositor thread without layout jank or hardcoded pixel guesses.
The arrow rotates with an Apple spring settle (`transform: rotate(180deg)` with `cubic-bezier(0.16, 1, 0.3, 1)` over `260ms`).

```css
/* target */
.faq-item {
  transition: border-color var(--quick-duration) ease, box-shadow var(--quick-duration) ease;
}

.faq-answer {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 260ms var(--spring-easing);
  overflow: hidden;
}

.faq-answer > div {
  min-height: 0;
}

.faq-item.active .faq-answer {
  grid-template-rows: 1fr;
}

.faq-arrow {
  color: var(--text-tertiary);
  transition: transform 260ms var(--spring-easing), color var(--quick-duration) ease;
}

.faq-item.active .faq-arrow {
  transform: rotate(180deg);
  color: var(--accent);
}
```

## Repo conventions to follow

- Uses existing token `--spring-easing: cubic-bezier(0.16, 1, 0.3, 1);`
- In `index.html`, the `.faq-answer` contains a `<p>` tag which acts as the inner grid item.

## Steps

1. In `static/css/style.css`:
   - Replace `.faq-answer { max-height: 0; ... }` with the CSS Grid `grid-template-rows: 0fr` structure.
   - Set `.faq-answer p { min-height: 0; overflow: hidden; }`.
   - Update `.faq-item.active .faq-answer` to `grid-template-rows: 1fr`.
   - Ensure `.faq-arrow` uses `260ms var(--spring-easing)`.

## Boundaries

- Do NOT alter JavaScript click handling in `static/js/app.js`.
- Do NOT change markup classes in `index.html`.

## Verification

- **Feel check**:
  - Click on both short FAQ items (e.g. "Is FlashDL free?") and longer multi-line items.
  - Confirm that expansion speed feels identical and natural regardless of content length.
  - Notice the arrow rotates and lands with a crisp, non-bouncy settle.
- **Done when**: No clipping occurs, and accordion expands smoothly at consistent physical velocity.


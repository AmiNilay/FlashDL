# 002 — Staggered Hero Entrance & Tactile Dock Feedback

- **Status**: TODO
- **Commit**: 718f239
- **Severity**: HIGH
- **Category**: Purpose & frequency / Physicality
- **Estimated scope**: 2 files (`static/css/style.css`, `index.html`)

## Problem

The initial page load feels static and flat. The hero elements (`.pill-badge`, `.hero-title`, `.hero-subtitle`, and `.download-container`) all load with uncoordinated, instantaneous display or flat linear opacity (`static/css/style.css:291`).
Furthermore, when interacting with the `.download-container` (typing, clearing, or pasting), the dock lacks physical presence and tactile direct-manipulation feedback.

```css
/* static/css/style.css:291 — current */
.fade-in { animation: fadeIn 0.6s ease-out forwards; opacity: 0; }
.fade-in-up { animation: fadeInUp 0.6s ease-out forwards; opacity: 0; transform: translateY(16px); }
```

## Target

1. A choreographed, staggered page entrance using Apple's fluid decelerating curve (`cubic-bezier(0.16, 1, 0.3, 1)`):
   - `.pill-badge`: enters at `0ms`, duration `320ms`, translateY `6px` -> `0`.
   - `.hero-title`: enters at `60ms`, duration `360ms`, translateY `10px` -> `0`.
   - `.hero-subtitle`: enters at `120ms`, duration `360ms`, translateY `10px` -> `0`.
   - `.download-container`: enters at `180ms`, duration `400ms`, translateY `14px` -> `0` with subtle glow expansion.
2. Tactile interaction on the download dock:
   - Prefix link icon subtly rotates (`rotate(-12deg)`) and shifts color on focus.
   - Clear button scales up with spring settle (`scale(0.8)` -> `scale(1)`) when text is typed, rather than popping abruptly.
   - Paste button shows an active wave animation on paste (`pulse-success`).

```css
/* target */
.hero-stagger-1 { animation: appleEntrance 320ms var(--spring-easing) both; animation-delay: 0ms; }
.hero-stagger-2 { animation: appleEntrance 360ms var(--spring-easing) both; animation-delay: 60ms; }
.hero-stagger-3 { animation: appleEntrance 360ms var(--spring-easing) both; animation-delay: 120ms; }
.hero-stagger-4 { animation: appleEntrance 400ms var(--spring-easing) both; animation-delay: 180ms; }

@keyframes appleEntrance {
  from { opacity: 0; transform: translateY(12px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.input-box:focus-within .prefix-icon {
  transform: rotate(-12deg) scale(1.08);
  transition: transform 180ms var(--spring-easing), color 180ms ease;
}

.clear-btn {
  transform: scale(0.85);
  transition: transform 140ms var(--spring-easing), opacity 140ms ease, background-color 140ms ease;
}
.clear-btn.visible {
  transform: scale(1);
  opacity: 1;
}
```

## Repo conventions to follow

- Existing token: `--spring-easing: cubic-bezier(0.16, 1, 0.3, 1);`
- Reduced-motion safeguard in `static/css/style.css`.

## Steps

1. In `static/css/style.css`:
   - Replace generic `.fade-in` and `.fade-in-up` on hero elements with the choreographed `.hero-stagger-*` system.
   - Add the tactile focus transform for `.prefix-icon` and spring scale on `.clear-btn`.
2. In `index.html`:
   - Assign `hero-stagger-1` through `hero-stagger-4` to the badge, title, subtitle, and dock.
3. In `static/js/app.js`:
   - Update `toggleClearBtn` to add/remove class `.visible` alongside `style.display`.

## Boundaries

- Do NOT slow down keyboard entry or paste operations.
- Do NOT touch backend Python code.
- Must respect `prefers-reduced-motion`.

## Verification

- **Feel check**:
  - Refresh the page: the hero should present a unified, natural waterfall entrance completed in under 450ms.
  - Focus into the input field: link icon gently tilts.
  - Paste text: dock highlights with Apple accent glow.
- **Done when**: Hero entrance feels organic, and input dock reacts with physical responsiveness on every interaction.


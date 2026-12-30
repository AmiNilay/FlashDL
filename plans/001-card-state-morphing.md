# 001 — Seamless Card State Morphing (Idle -> Skeleton -> Result)

- **Status**: TODO
- **Commit**: 718f239
- **Severity**: HIGH
- **Category**: Missed opportunities & Physicality
- **Estimated scope**: 2 files (`static/css/style.css`, `static/js/app.js`)

## Problem

When the user submits a link to analyze, the transition between states is jarring:
1. `skeletonLoader.style.display = "block"` snaps the skeleton card onto the screen instantaneously (`static/js/app.js:304`).
2. When analysis completes, the skeleton card abruptly turns off and `#result-area` appears with an uncoordinated pop (`static/js/app.js:342-348`).
3. The sudden appearance of thumbnail, badges, and action buttons lacks fluid continuity.

```javascript
/* static/js/app.js:304 — current */
skeletonLoader.style.display = "block";
skeletonLoader.style.opacity = "1";

/* static/js/app.js:342 — current */
skeletonLoader.style.opacity = "0";
setTimeout(() => {
  skeletonLoader.style.display = "none";
  resultArea.style.display = "block";
  resultArea.style.opacity = "0";
  requestAnimationFrame(() => { resultArea.style.opacity = "1"; });
}, 280);
```

## Target

A seamless physical state morph using hardware-accelerated crossfades and spring scale transitions:
1. When entering analysis: Skeleton scales up smoothly from `scale(0.97)` and `opacity: 0` to `scale(1)` and `opacity: 1` over `220ms` using `cubic-bezier(0.16, 1, 0.3, 1)`.
2. When resolving result: Skeleton scales out gently (`scale(0.98)` + `opacity: 0`) while `#result-area` arrives along the exact same path (`scale(0.97)` -> `scale(1)` + `opacity: 1`).
3. Inside `#result-area`, elements enter with a subtle 40ms stagger (thumbnail -> title -> action pills).

```css
/* target in static/css/style.css */
.skeleton-card, .result-card {
  transform-origin: center top;
  transition: opacity 220ms var(--spring-easing), transform 220ms var(--spring-easing);
}

.result-card.state-enter {
  animation: resultSlideUp 260ms var(--spring-easing) forwards;
}

@keyframes resultSlideUp {
  0% { opacity: 0; transform: translateY(8px) scale(0.97); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

.result-card .res-details > * {
  animation: resultChildStagger 240ms var(--spring-easing) both;
}
.result-card .res-details > *:nth-child(1) { animation-delay: 40ms; }
.result-card .res-details > *:nth-child(2) { animation-delay: 80ms; }
.result-card .res-details > *:nth-child(3) { animation-delay: 120ms; }

@keyframes resultChildStagger {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
```

## Repo conventions to follow

- Existing timing token: `--spring-easing: cubic-bezier(0.16, 1, 0.3, 1);`
- Reduced motion query in `static/css/style.css`:
  ```css
  @media (prefers-reduced-motion: reduce) {
    .result-card, .skeleton-card { animation: none !important; transform: none !important; }
  }
  ```

## Steps

1. In `static/css/style.css`:
   - Add `.state-morph` and `@keyframes resultSlideUp` and `@keyframes resultChildStagger`.
   - Update `.result-card` and `.skeleton-card` to use unified `transform-origin: center top`.
2. In `static/js/app.js`:
   - When revealing `#result-area`, toggle class `.state-enter` to initiate the coordinated entrance.
   - Clean up `.state-enter` on reset.

## Boundaries

- Do NOT alter any DOM IDs (`res-thumb`, `res-title`, `res-link`).
- Do NOT alter backend API contracts.
- Motion properties only (`transform` and `opacity`).

## Verification

- **Mechanical**: Inspect that no lint or syntax errors occur in `static/js/app.js` and `static/css/style.css`.
- **Feel check**:
  - Run the application (`python app.py`) and enter a URL.
  - Observe the transition into skeleton loading: it should appear grounded and calm, not jumpy.
  - Observe the transition to result: thumbnail and actions cascade into place within 260ms.
  - Enable `prefers-reduced-motion` in DevTools Rendering panel: transitions drop transforms and gently cross-fade.
- **Done when**: No layout jumping occurs between idle, skeleton, and result states.


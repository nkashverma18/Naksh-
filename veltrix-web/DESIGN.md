# Veltrix Web — DESIGN.md

## Visual system
- Palette: void `#05030a`, panel `rgba(22,12,42,.55)`, violet `#8b5cf6`, neon `#a855f7`, orchid `#c084fc`, deep `#4c1d95`. Text `#f1ecff`, muted `#a79cc4`.
- Type: Sora (headings, wide tracking on the wordmark), Inter (body).
- Surfaces: glass cards with a 1px violet line; spotlight glow follows the pointer or finger; animated conic edge on hover / press.
- Desktop uses `backdrop-filter`; phones and coarse pointers use solid translucent surfaces (cheaper to paint).

## Motion spec (measured by intent, not copied from a reference — no reference page was supplied)
| Effect | Trigger | Duration / easing | Properties | Mobile behaviour |
|---|---|---|---|---|
| Curtain intro | first visit per session | 900 ms hold + 1050 ms open, ease-out cubic | transform | same |
| Split-text headings | enters viewport | 750 ms, 30 ms stagger per char, ease-out cubic | transform, opacity | same |
| Reveal / curtain reveal | enters viewport | 700 ms / 1100 ms | opacity, transform, clip-path | same |
| Magnetic field | pointer / finger position | 30 fps desktop, 24 fps phone, needle count capped (1500 / 520) | canvas | ghost pointer wanders when idle so it is visible without hover |
| Gesture effects | tap → ripple, swipe → streak, circle → vortex | 500–1100 ms | canvas | passive touch listeners, scrolling never blocked, vibration on swipe/circle where supported |
| Trail | pointer / finger movement | 420–520 ms fade | canvas | shorter, no shadow blur |
| Aurora, orb, marquee, progress bar | ambient | 3–32 s loops | transform, opacity | one aurora blob on phones |
| Count-up numbers | enters viewport | 1.1 s ease-out | text | final value is in the HTML |

## Rules
- Animate transform and opacity (canvas aside). Loops pause when off-screen or the tab is hidden; the gesture canvas runs only while something is visible.
- `prefers-reduced-motion`: curtain, trail, gestures, aurora, marquee and loops are disabled; content is shown immediately.
- Nothing meaningful depends on hover only; press (`:active`) states mirror hover.
- Touch targets are at least 40–46 px high on phones.

## Not verified
No browser was available while this was written. Visual fidelity, frame rate on real phones and the feel of the gestures have not been measured; check them on a device.

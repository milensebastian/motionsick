# Comfort Zone — release readiness report

This is the historical browser-only review. The subsequently added native companion has its own [desktop release report](DESKTOP_RELEASE_REPORT.md) and [acceptance checklist](DESKTOP_TESTING.md).

Reviewed 2 December 2026. Status: ready for physical-device acceptance testing, not a physically validated release. Existing UI and relay architecture were retained; no desktop companion was added.

## Implemented

- Optional, locally persisted text avoidance in the app's Reading workspace, enabled by default. DOM text line rectangles and the notes field form protected regions. Dots fade spatially before those regions and keep their trajectories. Geometry is cached and refreshed after layout/content/font changes; large documents fall back to protecting the article rectangle. Horizon cues are suppressed in this mode. External pages, cross-origin frames and other apps are not inspected.
- Relative luminance and black/white contrast comparison, with nominal 3:1 core contrast through an automatic opacity floor on known solid backgrounds. Polarity fades out, swaps and fades in. Per-dot sampling supports mixed surfaces. Images, gradients and unrecognised CSS surfaces use outlined white fallback. Manual colours and zero intensity remain respected. Fades, sampling delay, transitions, horizon and antialiased edges do not have a guaranteed 3:1 contrast.
- Exact integration of smoothed visual velocity for consistent travel at 60/120 Hz, capped frame gaps, invalid-frame rejection and stable peripheral wrapping. This integrates rendered movement, not physical vehicle velocity.
- Equivalent screen-angle normalization; calibration invalidation on screen rotation or acceleration-source changes; gyro mapping follows selected axes/inversions; missing orientation cannot fabricate a new horizon offset. Static calibration is not complete gravity removal during arbitrary 3D rotation. Repositioning requires recalibration.
- Immediate suspension-state handling plus a 1.5-second stale threshold checked every 300 ms; stale readings clear calibration and pause live cues. Reconnection does not automatically restart motion. The sender requires an open, connected transport and uses volatile samples to avoid replay after disconnection.
- Relay event-flood protection, calibration throttling and invalid-packet attempt limiting, while preserving authentication, one-phone pairing, expiry, duplicate rejection and room isolation. Rapid hidden/idle states are no longer discarded by the previous status throttle.
- Canvas pixel allocation capped near four million pixels; offscreen/hidden animation scheduling suspended; observers, animation frames, event handlers and timers cleaned up. Wake-lock acquisition is guarded against duplicate requests; late ping replies do not update disposed connections.
- Fixed Reading's active flag so Stop and Escape clear its canvas rather than leaving stationary indicators.

## Validation evidence

- All 31 automated tests pass: the original 17 plus 14 regression tests. Coverage includes text-mask geometry, luminance/opacity on light/dark/grey/mixed values, polarity fades, refresh-rate equivalence, invalid frames, orientation/source/mapping cases, transport reconnect without queued sample replay, rapid suspension events, fresh-server rejection of old credentials and flood protection.
- Production TypeScript/Vite build completes. Remaining build warnings: a roughly 545 kB minified JavaScript chunk (about 172 kB gzip), and harmless third-party PURE-comment annotations. Bundle splitting remains a performance improvement, not a failed build.
- `npm audit --json` reported zero known vulnerabilities across the installed dependency tree on 1 December 2026. This is advisory coverage, not a penetration test.
- Current-build local browser smoke checks: reading demo on light and mixed surfaces; Stop and Escape return to Off with no visible reading dots; text-avoidance preference remains disabled across reload and was restored to enabled; settings and reading layouts inspected at 390 px. No console errors were captured during the desktop reading checks. Canvas pixel inspection was unavailable through the browser tool, so Stop verification was visual, not a pixel-level assertion. These checks do not constitute a physical browser-matrix pass.
- No physical iPhone, Android, Windows Chrome pair or macOS Safari pair has been marked passed. See MANUAL_TESTING.md for all four required pairings and detailed evidence templates.

## Codebase review and remaining release gates

| Area | Review/fixes | Remaining evidence or limitation |
| --- | --- | --- |
| Security | Random capability tokens, hashed server credentials, same-origin checks, single-use invites, CSP/Helmet, bounded schemas/packets/rooms, rate limits, flood guard | No external penetration/load test. Public deployment still needs HTTPS, exact PUBLIC_ORIGIN and correct TRUST_PROXY; edge protection against unauthenticated connection floods is a host concern. |
| Privacy | No server persistence/replay of raw motion; local text analysis; local notes/preferences; tab-scoped credentials; no capture/analytics added | Relay can see live readings; this is not end-to-end encryption. TLS terminator/tunnel may see metadata. Browser storage survives beyond session for notes/preferences. |
| Performance | Bounded particles, canvas pixel cap, cached layout/contrast, stopped offscreen animation, frame-rate-independent integration | No real-device CPU, battery, sustained FPS, long-session memory or internet latency measurements. Large JS chunk remains. |
| Accessibility | Existing native labels, focus outlines, dialog trap, explicit start, reduced-motion notice, immediate Stop/Escape, aria-hidden canvas retained | Full screen-reader, zoom, touch-target and WCAG audit pending. The contrast target alone is not a compliance certification. |
| Mobile | Existing responsive layouts retained; new optional control uses native checkbox | 390 px Reading/Settings smoke checks completed; physical Safari/Chrome, other widths, zoom and full interaction acceptance remain required. |
| Lifecycle | Listener/observer/RAF/timer cleanup reviewed; wake lock and late acknowledgements guarded | Heap profiling and repeated suspend/resume testing on actual browsers pending. |
| Production | Same-origin Node/Socket.IO service, health route, non-root Docker image, shutdown handlers, no-cache HTML | Docker image/deployed host not exercised in this review. One replica only; sessions vanish on restart. Static-only hosting cannot relay. |
| Errors/recovery | Explicit expired/duplicate/permission/network guidance, stale pause and recalibration, safe unknown-background fallback | Real permission denial, OS suspension and public-tunnel recovery must be physically tested. |

## References and interpretation

Text line geometry uses [Range.getClientRects](https://developer.mozilla.org/en-US/docs/Web/API/Range/getClientRects). The 3:1 target is informed by [W3C non-text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), but deliberate transparency and unknown surfaces prevent a universal guarantee. The explicit send guard follows [Socket.IO offline-behaviour guidance](https://socket.io/docs/v4/client-offline-behavior/) and the installed client's transport-shutdown behaviour.

Release requires completing the four physical pairings, the current-build visual/accessibility checks and representative performance measurements. No medical effectiveness or universal external-page text detection is claimed.


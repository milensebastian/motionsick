# Motion Sickness — implementation and verification

Reviewed 2 December 2026. Extension name: **Motion Sickness**. This is a local development build, not a published or store-reviewed extension. The independent browser and Tauri products are retained.

## Implemented

- Separate TypeScript extension project with packaged popup/settings, icons, Chromium MV3 service worker and an experimental Firefox event-page manifest. The popup retains Comfort Zone attribution while showing Motion Sickness as the product name.
- One extension-level authenticated Socket.IO connection and QR invitation, never one connection per tab. Repeated concurrent pairing actions share a pending request. Credentials stay in background memory / trusted session storage; webpage content scripts cannot read QR/session data or issue Start.
- Reused MotionFilter, DesktopMotion, Cues, CueEngine, contrast and validated preference modules. Dots/rings/dashes, all modes, intensity, size, speed, spacing, axes, edge placement, manual colours and local CSS Smart Contrast are available.
- Fixed transparent canvas in an isolated shadow root, pointer-events disabled, bounded pixel allocation, active-tab routing, duplicate injection guard and cleanup on Stop, hiding/navigation, port loss and stale frames. A numbered short-lived frame lease prevents replay; worker restart restores only valid authentication and never active/calibrated state.
- Optional webpage access, explicit enable/disable, immediate Stop, Escape and suggested browser shortcut. No capture/history/cookies/downloads/clipboard/microphone/camera permission and no analytics.
- New relay endpoint `/api/extension/sessions` admits valid extension origin shapes without changing existing session credentials, roles, room isolation, rate limits or browser/native endpoints. Origins are transport admission, not authentication.
- Shared connection labels distinguish connected readings, inactive sensors, known page suspension, interrupted/reconnecting transport, expired sessions, missing phone and calibration required. Native dashboard/floating controls and the browser display use the richer status. Phone UI includes the connection state, a permanent leave warning, best-effort beforeunload/pagehide handling, stale data detection and explicit re-enable instructions after visibility restoration. Existing optional Wake Lock remains best effort.

## Phone lifecycle investigation

| Event | Evidence available / implemented response |
| --- | --- |
| Switch phone tab or minimize browser | `visibilitychange` can deliver hidden immediately; display invalidates calibration and stops. Missing notification falls back to stale sample watchdog. |
| Lock screen | Often the same visibility/suspension path; actual OS event delivery varies. Wake Lock may prevent ordinary dimming while granted, not forced lock or process termination. |
| Close browser/tab | `pagehide`/beforeunload may warn or notify, but are not guaranteed on mobile. JavaScript stops. Stale sample detection pauses first; Socket.IO heartbeat later reports missing transport. |
| Lose internet | No queued samples are retained. The display sees stale data before heartbeat timeout; valid authentication is retried with backoff. |
| Wi-Fi to cellular | Existing credential can authenticate a replacement transport. Sequence acceptance resets only at authenticated reconnection; fresh readings/calibration and explicit Resume are required. |
| Return to suspended phone page | Phone asks to enable sensors again, then recalibrate and Resume on the display. |

No client can infer “browser permanently closed” versus “network unavailable” solely from missing packets. The UI reports observable suspension/inactivity/transport state, not a false certainty about the cause. Display stale threshold is 1.5 seconds; browser timers and the native/controller watchdog add scheduling bounds. Socket.IO's configured ping interval is 5 seconds with a 7-second timeout, so transport absence may appear later.

## Automated evidence

- 49 JavaScript/unit/integration tests passed, preserving all previous 41 (including the original 31). New coverage: extension origin admission, trusted control-page boundary, actual relay pairing/authentication/restoration, duplicate pairing suppression, suspension state, Stop/replay leases, worker-loss expiry and restricted-page targeting.
- Five Windows Rust tests passed. Native click-through, gate/watchdog and monitor/scaling tests are retained.
- Chrome/Edge and Firefox extension bundles built successfully with TypeScript checking.
- Browser production build passed. Existing large-chunk and upstream annotation warnings remain advisories.
- Production npm audit reported zero known vulnerabilities; this is not a security certification.
- Two installed-extension Playwright tests passed in isolated headless Chrome for Testing 159.0.8154.6 on Windows (21.2 seconds total). They exercised real extension APIs, actual authenticated local relay/Socket.IO traffic with synthetic packets, QR rendering, calibration/Start, underlying-button click-through, multiple tabs, page reload, Escape Stop, service-worker termination/restart without auto-resume, subsequent recalibration, phone disconnect, and overlay disable. A separate unmodified-package test verified optional host access is initially ungranted and Start disabled.
- The lifecycle browser test grants hosts through a test-only manifest copy; the distributed manifest remains optional. This does not verify human permission prompts, real-phone motion, branded Chrome/Edge installation or Firefox. The rendered light/dark test-page overlay screenshot was inspected. A missing favicon caused a fixture-only 404 log; it did not affect test assertions.
- Updated native Windows release executable and NSIS installer built successfully in `.tools/native-extension-target/release/`. The ordinary output executable was in use, so a separate target directory preserved the running app. Installer: `.tools/native-extension-target/release/bundle/nsis/Comfort Zone_1.0.0_x64-setup.exe`. It remains unsigned and has not been installed as part of this update.

## Physical evidence and remaining acceptance

No real-phone extension test, human Chrome/Edge permission-dialog test or physical Firefox run has been marked passed. Firefox is a built compatibility candidate, not supported/verified release evidence. Native physical observations from the previous desktop report apply to that earlier build; this update does not silently inherit new physical passes.

The manual matrix covers Chrome/Edge on Windows, Firefox if used, phone permissions/pairing, tab switching/navigation/reload, network interruption, phone closure, extension disable/enable, browser restart and native regressions. See [EXTENSION_TESTING.md](EXTENSION_TESTING.md). Sustained frame rates, CPU/battery and leak profiling remain physical acceptance work.

## Installation and permissions

1. Build from the project directory with `npm ci` and `npm run extension:build`.
2. Open Chrome's `chrome://extensions` or Edge's `edge://extensions`, enable Developer mode, choose **Load unpacked**, and select `browser-extension/dist/chrome`.
3. Open **Motion Sickness**, enter the updated relay's public HTTPS origin, click Pair phone / Generate QR and grant that relay permission.
4. Scan on the phone and enable sensors. Explicitly enable webpage overlays and grant webpage access. Calibrate and Start.

Required permissions are storage and scripting. Optional origins cover the selected relay and, when enabled, ordinary HTTP/HTTPS webpages so the overlay follows tabs. This is broader than one-site access and is explained before use. The implementation never transmits page data. Revoking permissions stops/disconnects the extension.

Archives: `browser-extension/releases/Motion-Sickness-Chrome-Edge.zip` and `Motion-Sickness-Firefox-experimental.zip`. Extract before Load unpacked. Firefox temporary installation selects `browser-extension/dist/firefox/manifest.json` through about:debugging; it disappears on restart. Store submission/signing/privacy review is not performed.

Commands: `npm test`, `npm run extension:build`, `npm run extension:test:browser`, `npm run build`, `./scripts/desktop.ps1 test`, `./scripts/desktop.ps1 build`. Browser integration needs Playwright's Chromium installed; use `PLAYWRIGHT_BROWSERS_PATH=.tools/playwright` for this workspace's downloaded browser.

## Limitations and future phone application

The extension draws only inside allowed webpages. Browser UI, stores, built-in PDF viewers, top-layer/fullscreen restrictions and other desktop apps are outside that guarantee. The native companion remains the system-wide option. Stop native cues while using extension cues to prevent visual duplication.

CSS sampling cannot guarantee arbitrary-page contrast; unknown surfaces use outlined white. There is no screen capture, OCR or arbitrary-page text avoidance. Tab URLs are used transiently for local injection decisions and are not logged or transmitted. The relay sees live motion and connection metadata; settings stay local.

A future native Android/iOS sensor application would need explicit OS motion permission, authenticated secure transport, battery/thermal measurements, reconnection, lifecycle/background-mode compliance and physical orientation/calibration validation. iOS/Android background restrictions still apply. Such an app is not implemented here, and a closed phone browser cannot keep streaming.

## References

The worker design follows [Chrome's service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), including WebSocket activity improvements in Chrome 116, while retaining a fail-closed canvas lease. Firefox's separate background implementation follows [Mozilla's background manifest reference](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background). Webpage access follows [Chrome content-script permissions](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts). Automated tests use isolated bundled Chromium because [Playwright documents that branded Chrome/Edge removed command-line extension sideload flags](https://playwright.dev/docs/chrome-extensions).

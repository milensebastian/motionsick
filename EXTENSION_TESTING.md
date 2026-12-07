# Motion Sickness acceptance testing

Record PASS / FAIL / NOT RUN for each case with browser version, OS, package hash, real phone model/OS/browser, network, relay revision and date. Synthetic packets do not establish phone sensor support. Never include credentials or QR secrets in shared evidence.

| Browser on Windows | Unpacked installation | Real phone pairing | Tabs/reload | Suspension/network | Restart/disable | Physical status |
| --- | --- | --- | --- | --- | --- | --- |
| Chrome 116+ | Pending | iPhone + Android pending | Pending | Pending | Pending | Not physically verified |
| Microsoft Edge | Pending | iPhone + Android pending | Pending | Pending | Pending | Not physically verified |
| Firefox 140+ experimental | Pending | Pending | Pending | Pending | Pending | Not physically verified |

## Setup and permissions

Build with `npm run extension:build`. Load `browser-extension/dist/chrome` using Chrome/Edge's Load unpacked control. For Firefox load `dist/firefox/manifest.json` temporarily using about:debugging. Check that the displayed name is **Motion Sickness**, with Comfort Zone branding inside the popup. Start must be disabled before calibration. Do not bypass browser security restrictions.

Decline the relay host permission: no session should be created. Grant it and generate QR. Decline webpage access: cues remain disabled and the popup explains why. Grant webpage access deliberately and verify ordinary pages can receive an overlay. Check the manifest requests only storage/scripting plus optional HTTP/HTTPS access, and no capture/history/cookies permissions. Revoke an origin during a session: cues stop and the connection ends. Re-enable explicitly before pairing again.

## Pairing, motion and Stop

Use an updated HTTPS relay. Pair real iPhone Safari and Android Chrome separately. Verify permissions from the phone's Enable button, finite changing sensor readings and 40-reading stationary calibration. Start explicitly. Verify dots/rings/dashes, all modes, intensity including zero, speed, size, spacing, axes and edge placement. Check light, dark, grey and mixed pages; unknown video/image surfaces must use fallback without requesting screen capture.

Click/drag/select/scroll controls underneath a visible indicator. There must be no page overflow, click interception or focus stealing. Zoom and resize at different DPI scales. Stop from popup, Escape and assigned Alt+Shift+X. Confirm every tab's canvas is removed and does not reappear without Start. Repeat rapid Start/Stop ten times. Use browser performance tools to check RAF/listener/observer cleanup, CPU and memory over 15 minutes; record measurements rather than claiming 60/120 Hz.

## Tab and worker lifecycle

Open three ordinary pages in two windows. Start on one, switch tabs and focus windows, open/close tabs, reload and navigate cross-site. Only the active tab of the last-focused window should show cues. Verify one extension-level session/phone connection, no duplicate overlays and no duplicate RAF loops. Browser internal pages, stores and built-in PDF viewers should show no overlay and the popup should explain the limitation. Test site fullscreen separately; do not promise top-layer coverage.

Close the popup while running. Suspend/terminate the background worker from the extension inspector; content leases must clear the overlay after about 1.2–1.4 seconds while page timers run. On worker recovery, verify the existing session can authenticate but Start is disabled until fresh calibration. Browser restart requires a fresh pairing and never resumes cues. Disable/enable the extension and verify old canvases disappear; no automatic Start. Revoke page permission and confirm future injections stop.

## Phone lifecycle and connection recovery

1. Switch phone tabs, minimize, lock for 30 seconds, then restore. A delivered hidden notification pauses immediately; otherwise stale readings clear after the watchdog interval. Distinguish suspended from disconnected when evidence allows. Return prompts Enable sensors, recalibrate and Resume. Do not mark merely missing samples as proof the phone browser was closed.
2. Close the phone browser completely. Streaming ends. Verify the display first detects inactive/stale readings and later transport absence; it must not claim continued sensors. Reopen the same phone tab if its valid session credential survived, or pair anew.
3. Disable network without cellular fallback, then restore; repeat Wi-Fi-to-cellular switching. Expect interrupted/reconnecting status, credential reauthentication, no packet replay, cleared calibration and deliberate Resume.
4. Pause sensors while keeping the socket open. Status should say connected but sensors inactive, not network failure. Deny sensor permission and verify clear instructions without fabricated motion.
5. Restart the relay; old credentials must fail and a fresh QR must be required. Test ten-minute invitation expiry and two-hour session expiry. Pair a second phone using a claimed invite; it must fail without replacing the first.
6. Inspect the native floating controls and browser dashboard during the same categories of interruption, using separate sessions. Verify their controls, tray/watchdog and native overlay still work. Do not run both sets of cues during normal use.

Wake Lock and beforeunload warnings are best effort. Mobile browsers can omit leave warnings and terminate pages without notifications. A future native phone application would need platform-specific sensor/background-lifecycle work; this extension cannot keep a closed phone browser alive.

## Evidence record

Browser/OS/package hash: ___  Phone/network/relay: ___
Permission grant/deny/revoke: ___  QR/real sensor/calibration: ___
Tab/reload/navigation/close: ___  Worker suspension/restart: ___
Stop/click-through/cleanup: ___  Phone lock/closure/network: ___
Native/browser regression checks: ___  CPU/memory/frame-time/RTT: ___
Failures and reproduction: ___  Release decision: ___

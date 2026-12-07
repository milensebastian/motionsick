# Comfort Zone — physical-device acceptance procedure

Status: NOT PHYSICALLY VERIFIED. Complete every test separately for each pairing below. A simulated demo or automated fixture is not a physical pass.

| Run | Phone | Display | Status |
| --- | --- | --- | --- |
| A | iPhone Safari | Windows Chrome | Not run |
| B | iPhone Safari | macOS Safari | Not run |
| C | Android Chrome | Windows Chrome | Not run |
| D | Android Chrome | macOS Safari | Not run |

## Preparation for each run

Record date, app revision/build, phone model, phone OS/browser version, laptop model, OS/browser version, screen refresh rate, zoom, network type, relay location, and tunnel/provider. Use non-sensitive sample notes. Test while stationary with the phone secured; no driving is needed.

Run `npm run build`, then `npm start`. Keep the relay and HTTPS tunnel running. Open the same public HTTPS origin on the display before generating a QR. `localhost` on the phone refers to the phone. A localhost demo cannot validate remote pairing. Use one relay instance; restart invalidates sessions. Start from default settings and stop the demo before live testing.

## Execute steps 1–12 for A, B, C and D

1. **Permissions.** Generate a fresh QR, scan it and open directly in the named phone browser, not an embedded app. Before tapping Enable motion sensors, values must remain empty. Tap Enable and record prompts. On iPhone allow motion/orientation. On Android a prompt may not appear: verify readings rather than requiring a prompt. Repeat with denied/restricted sensor access; confirm a useful message and no live cues. Restore site permission and reload to recover. Never bypass a certificate warning.
2. **Real data.** Verify the phone displays finite X/Y/Z acceleration values that change when gently moved. Verify the display reports sensors active. Stop the demo to exclude generated movement. In browser developer tools, optionally inspect sample events for increasing sequence numbers, finite vectors and orientation values or null. Do not publish credentials or record private sensor payloads. Record actual sample cadence if measured; the transmission ceiling is 25 Hz, not a guaranteed device rate.
3. **Calibration.** Hold the phone still in its intended placement. Calibrate on the display; expect completion after 40 received samples (roughly two seconds). Start only after completion. At rest, dots should settle rather than continue drifting. Pause phone sensors during calibration; it must not become falsely ready. Re-enable, recalibrate and restart.
4. **Response and axes.** Move gently left/right and forward/back, then reverse. Record direction for each axis, including the Z mapping and inversion controls. Repeat in portrait, both landscape directions and upside-down orientation if supported. A screen-angle change must clear calibration; recalibrate before resuming. Changing physical placement without a screen-angle event also requires manual recalibration. Gravity-inclusive fallback is not full 3D gravity compensation.
5. **Motion continuity.** Test minimal/balanced/immersive, dots/rings/dashes, all edge placements, speed 10/75/150, smoothing 40/160/400 and minimum/maximum size. Confirm no visible teleport at wrapping, stable paths when changing mode, soft reversals and no fabricated movement at rest. Observe for 60 seconds per representative setting; record stutters rather than assuming 60 fps.
6. **Latency.** Record at least 30 relay RTT readings on both devices over one minute: minimum, median, p95 and maximum. RTT measures that device to relay and back, not sensor-to-display latency. For end-to-end response, film phone movement and display together at a known frame rate; compare movement onset with cue response for 10 repetitions. Report frame count/fps and smoothing settings. Do not subtract unsynchronised phone/laptop clocks. Record visible delay and jitter; no medical or universal latency threshold is claimed.
7. **Stop.** While moving, test Stop, floating Stop cues and Escape separately. Confirm all canvases clear, including Reading, with no stationary dots left. Start again only deliberately. Repeat at zero intensity, after switching tabs, and after closing the pairing dialog. Stop must remain keyboard accessible.
8. **Suspension.** Background the phone for 10 seconds, then lock it for 30 seconds. Repeat by backgrounding the display. Phone hidden/idle notifications should pause immediately when delivered; otherwise the display watchdog clears stale readings after approximately 1.5–1.8 seconds while the display is active. Browser suspension can delay timers. Return to both pages: motion must not auto-resume; enable sensors if necessary, calibrate, then Start/Resume. Verify wake lock is best-effort and released when sensors are paused.
9. **Network interruption.** Disable phone Wi-Fi for 10 seconds without cellular fallback, restore it, then repeat with Wi-Fi-to-cellular switching. Observe safe pause, automatic transport retry, and no replay burst. Keep the original phone tab and resume credential. Re-enable sensors, recalibrate, then resume explicitly. If the session has expired, generate a new QR. Repeat interruption on the display network.
10. **Relay restart.** Stop the relay, confirm stale cues disappear, restart it, and check the old session reports expired/not found. Open the public origin again if the tunnel URL changed. Generate a new QR and repeat permission/calibration/start. Old invitations must not regain access. Automated tests cover fresh relay-instance credential rejection; this step covers actual process and network recovery.
11. **Duplicates and expiry.** Scan a claimed invitation on a second phone: it must be rejected without stealing the session. Refresh the original phone tab: the stored credential may reconnect, with deliberate recalibration/start. A duplicated tab with the same credential replaces the older connection; close the old tab. Test an unused invitation after 10 minutes and an active session after 2 hours. Expiration must stop cues and instruct new pairing. Do not shorten production limits to fake this physical pass.
12. **Repeated use.** Run 20 start/stop and Reading/Settings transitions, then a 15-minute session. Record CPU, frame durations, memory/retained DOM/listener trends in browser performance tools after garbage collection, plus phone heat/battery observations. Offscreen or hidden canvases should stop scheduling continuous animation. No measured performance or leak-free claim can be made before recording results.

## Reading, contrast, accessibility and privacy checks

- Enable “Avoid text in the reading workspace”. Change text size 15–26 px, resize the display, zoom to 200%, switch article/notes, and scroll. Indicators should remain at the periphery and fade before text, without steering or frequent repositioning. The complete notes field is protected conservatively. Disable the option and verify the original paths remain. The horizon is hidden in Reading while avoidance is enabled. No detection outside this app is promised.
- Check light, dark and mixed surfaces: black on light, white on dark, independently per dot. Check a solid grey surface in a disposable local development fixture. The automated suite also covers grey and alternating mixed values. Change polarity and inspect the fade-out/swap/fade-in transition. At background boundaries the 200 ms sampling interval and intentional fades can temporarily fall below the nominal target.
- Use a disposable CSS image/gradient fixture to verify outlined white fallback. Unknown backgrounds have no contrast guarantee. Test Always Black, Always White and Custom Colour; these bypass the automatic target. Zero intensity must hide all indicators. Automatic mode may raise nonzero core opacity to reach its nominal 3:1 target; fades and thin antialiased edges are exceptions.
- Toggle text avoidance, change a preference, reload and confirm persistence; cues must remain off. Notes stay in localStorage and can remain after session expiry. Test denied storage access and copy notes before closing if storage fails.
- Keyboard-test every control, visible focus, dialog Tab/Shift+Tab containment, Escape and focus restoration. Use NVDA on Windows and VoiceOver on macOS/iPhone where available. Verify labels, status announcements and meaningful disabled states. Decorative canvases must stay out of the accessibility tree.
- Inspect 390 px, 768 px and desktop widths plus 200% zoom. Check all controls, long recovery messages, QR dialog and text input for clipping or horizontal scrolling. Check reduced-motion settings: nothing starts automatically, and explicit demo/live controls remain available.
- Verify there is no screen-capture prompt, no reading text in relay packets, and no sensor payload logging in the app. Hosting/tunnel services may log connection metadata; check their configuration separately.

## Result record (copy for each run)

Run ID: ___  Date/tester: ___  Build: ___
Phone/model/OS/browser: ___  Display/model/OS/browser: ___
Network/relay/refresh-rate/zoom: ___
Steps 1–12: mark each PASS / FAIL / BLOCKED / NOT RUN, with evidence: ___
Reading/contrast/accessibility/privacy results: ___
RTT min/median/p95/max and count: ___
End-to-end frame measurements and smoothing: ___
CPU/frame-time/memory observations: ___
Recovery timing and failures: ___
Screenshots/recordings (no credentials): ___
Release decision and remaining defects: ___

A pass applies only to the recorded combination. These tests do not establish symptom reduction, parity with Apple's algorithm, or support for arbitrary external webpages.

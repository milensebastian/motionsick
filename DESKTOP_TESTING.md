# Desktop acceptance testing

No row is a physical pass until a tester records evidence. Scripted sensor fixtures and native policy unit tests do not prove real phone compatibility, click-through, macOS Spaces or monitor behaviour.

For an explicitly synthetic local UI check, run `npx tsx scripts/desktop-fixture.ts`, enter `http://127.0.0.1:3002` in the desktop dashboard, generate a pairing session, calibrate, and Start. This loopback-only development script pairs a simulated sensor through the real relay and sends a stationary calibration interval followed by sinusoidal acceleration. It is not included in the packaged app. Stop it with Ctrl+C and disconnect the desktop before testing a real phone. Never report these generated readings as physical-device evidence.

## Matrix and evidence

| Platform | Native build | Real phone | Chrome | VLC | PDF reader | Borderless app | Mixed-DPI / hotplug | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Windows 10 | Record build | iPhone + Android | Not run | Not run | Not run | Not run | Not run | Pending |
| Windows 11 | Record build | iPhone + Android | Not run | Not run | Not run | Not run | Not run | Pending |
| macOS 14+ Apple Silicon | Record build | iPhone + Android | Not run | Not run | Not run | Not run | Not run | Pending |
| macOS 14+ Intel | Record build | iPhone + Android | Not run | Not run | Not run | Not run | Not run | Pending |

Record app build/hash, device/OS/browser versions, GPU, display positions/resolutions/scaling/refresh rates, relay origin/version, network and tester/date for every result. Use a supported hosted HTTPS relay updated with the desktop endpoint. Never put credentials or QR secrets in shared reports.

## Installation and safety controls

1. Install Windows NSIS exe as a normal user. Confirm icon, Start menu entry and uninstaller. On macOS open DMG, drag .app to Applications, then launch. Record unsigned/Gatekeeper/SmartScreen restrictions; do not label unsigned software signed/notarized and do not bypass OS security prompts as a test pass.
2. Open dashboard and controls; verify transparent overlays show no background/frame/taskbar entry. Start remains disabled before fresh calibration. Default Stop shortcut is Ctrl+Shift+X on Windows / Command+Shift+X on macOS. Test it while another application has focus.
3. Configure a different modified shortcut; verify it works globally, survives restart and the previous shortcut is unregistered. Try a reserved/conflicting shortcut: show failure and retain old shortcut. No arbitrary keystrokes should be collected.
4. Test floating Stop, tray/menu-bar Stop, dashboard Stop, Escape in dashboard, Pause/Resume and Exit. Every Stop must immediately remove cues on every monitor. Queue rapid Start/Stop actions: old frames must never revive overlays.
5. Close/minimize/hide the dashboard while cues run. Overlay should continue and controls remain usable; tray Show reopens dashboard. Closing the controls stops cues; tray Show restores controls. Exit must remove all native windows, tray icon, sockets and shortcut registration.

## Pairing and recovery

1. Enter hosted HTTPS origin; generate QR; pair real iPhone Safari and Android Chrome separately. Grant permission from the phone button. Verify finite changing readings, calibration, Start and live response. See MANUAL_TESTING.md for phone permission and latency procedures.
2. Open the browser app independently with another session. Confirm neither display steals the other's phone or state. Claiming an already paired invitation on a different phone fails.
3. Pause/lock/background phone; disconnect its Wi-Fi; interrupt display network; expire invite/session; restart relay. Expect no stale movement, useful recovery message, and explicit recalibration/restart after unsafe interruption. Old sessions after relay restart must fail.
4. Suspend/resume Windows/macOS and change displays while active. No spontaneous restart on wake. If a hidden controller is suspended by the OS, native watchdog must hide overlays; record recovery and do not claim uninterrupted support.
5. In a development build, terminate/reload the controller webview while cues run. Native watchdog should hide overlays within about 1.2 seconds; test that tray Stop still works. Do not test by modifying production security settings.

## Overlay and application interaction

For Chrome, VLC, a PDF reader and a borderless-windowed application: verify motion above the app, then click, drag, scroll, select text and operate underlying controls through a visible dot. Click-through must be demonstrated, not inferred from a CSS rule or unit test. Verify focus never moves to overlays, Alt-Tab/app switching works, menus remain usable and playback continues.

Repeat with maximized and ordinary windows, multiple monitors and desktop switching. On macOS test Spaces, native fullscreen apps, Mission Control and Stage Manager. Floating/auxiliary behaviour can vary by OS/application; record failures. On Windows verify normal desktop and virtual desktop behaviour separately; no universal virtual-desktop guarantee is made.

For games, use windowed or borderless-windowed mode. Exclusive fullscreen, protected content, elevated applications, secure desktops and anti-cheat may suppress overlays. No injection, hooks or bypasses are implemented or permitted by this test. Recommend borderless-windowed mode when blocked.

## Displays, rendering and privacy

- Connect 100%, 150% and 200% displays; put one left/above primary (negative coordinates). Confirm edge placement, logical sizes and sharpness; do not confuse physical with CSS pixels.
- Add/remove/reposition displays; change resolution, scaling, primary display and refresh rate while active. Within the two-second topology poll, old overlays should disappear and replacements remain stopped pending recalibration/start. Controls must return to a reachable display.
- Test all/primary selection. Ensure no overlay remains on a deselected display. Repeat twenty times and profile retained windows/listeners/heap.
- Compare 60/120 Hz where hardware supports them. Record actual frame-time median/p95/p99, long tasks, CPU and 15-minute battery/heat; no guaranteed frame rate is claimed. Stop/hidden windows must not run a continuing canvas RAF loop.
- Test dots/rings/dashes, modes, speed, smoothing, size, placement and manual colours. Automatic desktop contrast must be outlined fallback, never pretend to detect other apps. Reading retains local text avoidance and light/dark/mixed contrast.
- Verify no screen-recording, camera, microphone, accessibility or input-monitoring permission is requested merely to draw. A global shortcut uses OS registration, not key logging. Record any platform-specific permission restriction rather than silently requesting more access.
- Inspect app traffic: live sensor packets reach the chosen relay, which can see them; notes/text and desktop pixels never leave. No raw sensor history or session tokens should be in app logs or persisted settings. Local notes/preferences remain local. Relay hosting may log metadata.

## Result template

Test ID/platform/build: ___  Date/tester: ___
Hardware/displays/DPI/refresh: ___  Phone/OS/browser/network: ___
Each step: PASS / FAIL / BLOCKED / NOT RUN + evidence: ___
Click-through over each app: ___  Stop timing: ___
Latency/frame-time/CPU/memory measurements: ___
Suspend/reconnect/hotplug observations: ___
Installer/uninstall/signing status: ___
Remaining defects/release decision: ___

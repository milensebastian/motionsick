# Desktop verification report — 2 December 2026

Status: implemented Windows development build, with a native UI smoke test using synthetic sensor data. Not a signed distribution or a physically validated cross-platform release. The original browser application remains independently buildable and usable.

## Implemented

- Tauri 2 / Rust dashboard, independent hidden controller, floating controls and transparent topmost native overlay per selected monitor. Windows native styles provide layered, click-through, nonactivating tool windows. macOS source configures floating NSWindow, ignoresMouseEvents, Spaces and fullscreen auxiliary behaviour.
- The original MotionFilter, CueEngine, Cues, settings, Reading workspace and phone webpage are reused. No independent imitation motion engine was introduced.
- Desktop-specific session creation admits packaged Tauri origins while retaining existing authentication, isolation, single-use invitations, expiry, payload validation, rate limits and volatile sensor transport. The phone/browser protocol is preserved. Native users supply an updated hosted HTTPS relay; end users do not need a local development server.
- Start/Pause/Stop, tray Show/Hide/Stop/Exit, persistent configurable global Stop shortcut, dashboard hide/minimize behaviour and all/primary display selection. Physical monitor geometry and scale changes rebuild hidden overlays and require recalibration.
- Rust epoch gating rejects old frames after Stop. A native watchdog fails closed when controller publications stop. Heartbeat epoch synchronization recovers missed startup/display events without replaying Start. Phone reconnect resets sequence acceptance and requires calibration; relay loss clears connected sensor state.
- Unknown desktop backgrounds use outlined white cues; manual colours remain available. Owned Reading content retains local text detection and contrast. Other application text and pixels are never read.
- Packaged icons, Windows current-user NSIS installer with WebView2 bootstrap, and macOS app/DMG configuration. Signing secrets are not included. An optional manual CI workflow is supplied for a repository rooted at this directory.

## Automated evidence

| Check | Result |
| --- | --- |
| JavaScript tests (`npm test`) | 41 passed; all original 31 preserved |
| Native Rust tests | 5 passed on Windows |
| Browser TypeScript + Vite production build | Passed |
| Desktop TypeScript + Vite production build | Passed |
| Windows native release + NSIS packaging | Passed |
| Production npm dependency audit | 0 known vulnerabilities at check time |
| macOS compile / packaging / notarization | Not run on this Windows host |

Regression coverage includes shared motion calculations, invalid/stale/duplicate packets, reconnect, restarted phone sequence, missed native lifecycle events, calibration, session expiry, Start/Stop gate, watchdog, physical scaling/negative coordinates and Windows style policy. Style/geometry unit tests are not physical click-through or hotplug verification.

Build warnings: upstream Zod annotation comments are removed by Rollup; the existing browser bundle exceeds Vite's 500 kB advisory threshold (about 545 kB minified / 172 kB gzip). Desktop JS is about 424 kB / 132 kB gzip. Neither warning caused a failed build.

## Observed on the available Windows desktop

Host OS version reported by the runtime: Microsoft Windows NT 10.0.26300.0. This single-host check is not a Windows 10/11 compatibility matrix.

The release executable was launched directly, not through an installed NSIS copy. Native dashboard and floating controls opened. A loopback-only fixture paired a synthetic sensor through the actual authenticated relay; calibration completed and explicit Start displayed peripheral dots in a separate transparent native window.

The overlay remained visible above Chrome after the dashboard was minimized/hidden. Ctrl+Shift+X while Chrome had focus removed the overlay and changed the controls to stopped. Floating Resume restarted it; Dashboard restored the main window. A Settings click reached the dashboard while the full-display overlay was active. Stopping the test relay removed the overlay and displayed a reconnection/recalibration instruction. These are limited native UI observations, not universal click-through compatibility or timing guarantees.

Displayed loopback relay RTT was approximately 1–2 ms during this fixture. This is a local round trip, not phone-to-photon latency. Frame-rate distributions, whole-app/WebView CPU, battery usage and long-duration memory behaviour have not been measured. No guaranteed 60/120 Hz claim is made.

Two runtime defects were found and corrected during this validation: mismatched WebView2 environment arguments prevented multiple windows from opening, and a startup epoch race left the controller publishing obsolete state. The final build uses matching WebView2 arguments across all windows and heartbeat synchronization. Microsoft documents the shared-environment restriction in the [WebView2 environment reference](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/webview2-idl?view=webview2-1.0.4258.31).

## Not physically verified / environment limits

- No real iPhone or Android sensor test was performed. QR scanning, permission prompts, phone orientation, wireless latency and browser suspension remain pending.
- No macOS host was available. macOS source, entitlements and packaging configuration exist, but macOS compilation, app/DMG artifacts, Spaces, Retina, fullscreen and shortcut behaviour are unverified.
- Clean-machine Windows installation/uninstallation, Windows 10/11 coverage, multiple monitors, mixed DPI, hotplug, sleep/wake and tray menu actions still require the acceptance procedure.
- VLC, PDF readers, Office, borderless games, exclusive fullscreen and protected applications have not been validated. Chrome visibility and limited dashboard interaction do not establish those results.
- No signing or notarization was performed. No permanent relay was deployed or existing remote relay updated by this task. No CI run is claimed.

Use [DESKTOP_TESTING.md](DESKTOP_TESTING.md) for the full acceptance matrix. The synthetic fixture is development-only and is never included in production phone motion or the packaged application.

## Security, privacy and platform limits

The app does not capture screenshots, run OCR, collect desktop text, record keys, inject into games or bypass anti-cheat. Preferences, relay origin, shortcut and local Reading notes are persisted; raw sensor history and session credentials are not. The relay can see live sensor payloads and connection metadata, and the hosting provider may log metadata. Notes and desktop pixels are never transmitted.

The selected HTTPS origin receives pairing requests and motion transport. Tauri JS has narrowly scoped event/fullscreen permissions; custom Rust commands validate caller labels. Packaged auxiliary windows reject external navigation. A dependency audit is not a full security certification.

Automatic desktop contrast cannot guarantee a ratio over unknown surfaces. Text avoidance cannot protect arbitrary external content. Exclusive fullscreen, secure/elevated desktops, protected content, anti-cheat and OS window policies can suppress overlays. Borderless-windowed mode is the recommended compatibility path where allowed; there is no bypass. No screen-recording permission is required merely to draw.

## Exact build and run commands

From this directory with Node 22.12+, current Rust and platform build prerequisites installed:

```sh
npm ci
npm run desktop:dev
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run desktop:build
```

For this Windows workspace's local Rust installation:

```powershell
./scripts/desktop.ps1 dev
./scripts/desktop.ps1 test
./scripts/desktop.ps1 build
```

Windows output: `src-tauri/target/release/bundle/nsis/Comfort Zone_1.0.0_x64-setup.exe`.
macOS output paths, when built on a Mac: `src-tauri/target/release/bundle/macos/` and `src-tauri/target/release/bundle/dmg/`.

Run the independent browser relay with `npm run build` then `npm start`; deploy it behind HTTPS for real-phone use. Enter that service's public origin in the desktop dashboard, generate a new QR, enable phone sensors, calibrate and Start. See [README.md](README.md) for setup and signing preparation.

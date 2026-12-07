# Comfort Zone

## Motion Sickness browser extension

The new extension is named **Motion Sickness**. Build with `npm run extension:build`, then load `browser-extension/dist/chrome` using **Load unpacked** in Chrome or Edge's extensions page. A separate experimental Firefox build is generated in `browser-extension/dist/firefox`; it is not yet a verified Firefox release.

The extension uses one authenticated phone session across supported tabs, the existing motion/contrast renderer, optional webpage permissions, explicit calibration/Start, immediate Stop and short frame leases that clear stale overlays. The phone page, browser dashboard and native floating controls now distinguish sensor inactivity, suspension, reconnection and expired sessions. Closing the phone browser still stops its sensors; Wake Lock and leave warnings are only best effort.

Update the relay before pairing: the extension requires the new `/api/extension/sessions` endpoint. The existing browser/native endpoints remain available. Enter the public HTTPS relay origin once; it is remembered. Do not run extension and native cues simultaneously unless you deliberately want overlapping visuals.

See [extension installation and permissions](browser-extension/README.md), [acceptance tests](EXTENSION_TESTING.md) and [verification report](EXTENSION_RELEASE_REPORT.md). The normal browser and desktop commands below remain valid.

The native Tauri companion is in `src-tauri/` with a separate packaged frontend in `src/desktop/`. The browser application below remains independent. See [desktop architecture](DESKTOP_ARCHITECTURE.md), [desktop verification report](DESKTOP_RELEASE_REPORT.md), and [physical acceptance procedures](DESKTOP_TESTING.md).

## Desktop installation and pairing

The Windows build produces `src-tauri/target/release/bundle/nsis/Comfort Zone_1.0.0_x64-setup.exe`. This development installer is unsigned. It installs for the current user and bootstraps Microsoft WebView2 if needed; end users do not need Node or Rust. Installation on a clean Windows machine remains a manual acceptance test.

Launch Comfort Zone, enter the HTTPS origin of your deployed **updated** relay, choose Generate pairing QR, and scan it with the phone. Enable motion sensors, keep the phone page visible, hold it still while calibrating, then select Start. Each desktop QR creates its own session. A phone cannot simultaneously join a browser display and a desktop display using one session.

Use the floating Stop button, tray Stop, or **Ctrl+Shift+X** (Windows) / **Command+Shift+X** (macOS) to stop. The shortcut is configurable in Settings. Closing/minimizing the dashboard hides it; tray Exit quits the application. Reconnect, sleep/wake, sensor orientation changes and display changes require recalibration and explicit Start.

There is no bundled permanent public relay. For local development, run the server below and expose port 3001 through HTTPS; enter that public origin in the companion. `127.0.0.1:4040` is a tunnel inspection page, not the phone address. An optional `VITE_DESKTOP_RELAY_ORIGIN` build-time variable supplies the default address.

## Building the desktop companion

Developers need Node 22.12+, current stable Rust, and the platform prerequisites: Visual Studio C++ Build Tools plus WebView2 on Windows, or Xcode command-line tools on macOS. Build macOS artifacts on a Mac; the Windows installer does not contain a macOS application.

```sh
npm ci
npm run desktop:dev
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run desktop:build
```

On this Windows workspace, `./scripts/desktop.ps1 dev`, `test`, `check`, or `build` uses the workspace-local Rust installation if present. Other developers can use their normal Rust installation. Windows produces an NSIS installer; macOS configuration produces `.app` and `.dmg` artifacts with minimum macOS 14. Signing and notarization are not configured or claimed. Before distribution, supply your own Windows signing certificate and macOS Developer ID/notarization credentials through your release environment following the [Tauri distribution documentation](https://v2.tauri.app/distribute/). Do not commit signing secrets. The manual GitHub Actions workflow assumes this directory is the repository root; it has not been executed here.

Desktop Smart Contrast cannot inspect other applications: automatic colour uses outlined white cues, with manual overrides. Text detection only works within the owned Reading workspace. Exclusive fullscreen and anti-cheat software may hide external overlays; use borderless-windowed mode where supported. The app never captures the screen or injects into other processes.

A working React + TypeScript application with an Express / Socket.IO motion relay. The phone supplies real accelerometer, gyroscope, and orientation readings; the laptop renders subtle peripheral cues. The explicitly labeled demo is the only source of generated movement.

The updated renderer uses frame-based peripheral dot flow: dots fade before wrapping through edge zones, with continuous positions, eased direction changes, and gradual mode transitions. Preferences include speed, spacing, smoothing, size, shape, placement, colour, axis mapping, and an optional horizon. Validated preferences persist locally. Stop clears the renderer immediately.

The reading room offers light, dark, and mixed solid surfaces, sample long-form text, font sizing, local notes, and a motion preview. Smart Contrast chooses black/white separately for each dot using this page's CSS backgrounds. It does not capture the screen. Unknown/image/gradient/video backgrounds fall back to outlined white dots; manual black, white, and custom colours are available. See [the manual acceptance checklist](MANUAL_TESTING.md) for remaining real-device checks.

Experimental assistance, not medical treatment. Effectiveness is not established. Stop if symptoms worsen. Phone motion does **not** directly measure laptop or vehicle motion.

## Run locally

Requires Node.js **22.12+** (or 20.19+) and npm.

```sh
npm ci
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` and `/socket.io` to Express on port 3001. Try a demo without a phone; connect a phone only through a public HTTPS origin. An HTTP LAN address is not enough for iOS sensors.

```sh
npm test
npm run build
npm start
```

Production serves both the Vite build and Socket.IO on **port 3001**, or `PORT`. Environment variables are read from the process; `.env.example` documents them but `.env` files are not automatically loaded.

## Deploy the real cross-device app

Deploy this directory as a **single always-on Node/Docker web service** behind HTTPS. Static-only hosts cannot run this relay. The Dockerfile includes the frontend and backend. A `render.yaml` blueprint is included (uses a paid Starter service; review the host's pricing before provisioning).

1. Push the `comfort-zone` directory as a repository root, or set it as the deployment root directory.
2. Build with the Dockerfile, or run `npm ci && npm run build` followed by `npm start`.
3. Configure the host to forward HTTP and WebSocket upgrade traffic to `$PORT`. Configure `/api/health` as the health endpoint.
4. Set `PUBLIC_ORIGIN` to the exact public HTTPS origin, without a trailing slash. Set `TRUST_PROXY` to the number of trusted proxy hops for the host. Keep one replica: sessions are in memory, and service restarts invalidate them.
5. Open the **same HTTPS URL** on the laptop. The QR code uses that origin and routes the phone to `/phone`.

Alternatively, expose the production server through an HTTPS development tunnel you trust. Both devices need internet connectivity, but they can use completely different networks. Avoid proxy/browser caching for Socket.IO and keep the phone page in the foreground. No STUN/TURN service is necessary because the server relays WebSocket messages.

This workspace does not contain a hosting account or credentials. The app is prepared for deployment; it is not automatically published on an external Node host.

## Two-device acceptance test

1. Open the deployed HTTPS URL on a laptop; click **Connect phone**.
2. Scan the QR with an iPhone camera. Open directly in Safari (not inside another app's embedded browser).
3. Tap **Enable motion sensors**. Grant motion access in the browser prompt.
4. Place the phone securely relative to your seat. Click **Calibrate** on the laptop and hold still for about two seconds.
5. Click **Start Comfort Mode**. Move the phone and observe the edge cues. Check all three modes, sensitivity, intensity, indicator size, and axis mapping.
6. Put the phone on mobile data and the laptop on Wi-Fi; repeat. The relay RTT shown is a network quality indicator, **not** an end-to-end sensor latency measurement.
7. Lock or background the phone: cues should disappear within roughly 1.5 seconds after the last sample. Return to the phone page and explicitly resume on the laptop. Recalibrate after reconnection or screen rotation.
8. Press **Stop** or Escape: cues should disappear immediately. Disconnect and confirm the old pairing link cannot reopen the session.

Physical-device permissions, sensor quality, and cross-network latency must be checked using actual phones. Automated integration tests cover real Socket.IO clients with fixture packets; those packets are test-only and never used in live mode.

## Architecture and privacy

- React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide icons.
- Express 5 + Socket.IO 4, same-origin frontend and backend; WebSocket upgrade with polling fallback.
- Cryptographically random 256-bit owner, invite, and phone resume tokens. Invite is single-use and expires in ten minutes; sessions expire after two hours. Tokens are kept in tab-scoped storage; the server keeps credential hashes in memory.
- Pairing secrets travel in the URL fragment, not request URLs. The phone removes the fragment after saving its tab credential. Do not share pairing links: possession authorizes the initial phone claim.
- Distinct display/sensor roles, one phone per session, origin validation, capped room count, session-creation rate limiting, bounded packet size, schema validation, and rate-limited forwarding.
- Up to 25 Hz phone transmission; at most 40 Hz accepted by the relay. Volatile messages are dropped on interruption rather than queued. Sensor payloads are never written to disk or retained for replay. Operational infrastructure may log request metadata; it should not log WebSocket payloads or auth objects.
- Forty-sample calibration averages acceleration and angular offsets. Screen-axis rotation, configurable mapping, dead zone, bounded gain, and time-based exponential smoothing produce cues. Gravity-inclusive acceleration is a fallback, with calibration removing the stationary offset; it is not full inertial navigation or a validated vehicle-motion model.
- Orientation changes invalidate calibration. Missing samples and disconnected devices disable cues. Reconnection reauthenticates with the phone's resume token; a different phone cannot reuse a claimed invitation.
- The phone requests iOS motion and orientation permissions from the button gesture. Optional screen wake lock is released when disabled or disconnected. Backgrounded tabs stop transmitting.
- Reading text is stored only in browser localStorage. Browser pages can only render cues inside their own window; system-wide overlays require a native companion or OS integration.

For multiple replicas, add a shared session authority and Socket.IO adapter (plus correct transport affinity); do not simply increase the replica count. This implementation intentionally uses no database and persists no raw motion data.

## Development checks

`npm test` exercises actual relay sockets: owner authentication, single-use pairing, reconnect, room isolation, sample validation, duplicate suppression, role checks, calibration messages, disconnection, invitation expiry, and session expiry. Motion tests check calibration, gravity offsets, smoothing bounds, screen rotation, axis inversion, and angular wraparound.

Rendering, colour selection, and settings validation live in `src/cues/engine.ts`, `src/cues/contrast.ts`, and `src/preferences.ts`. The canvas adapter in `src/cues/Cues.tsx` owns animation and resize cleanup; the pure engine can be reused by a future desktop companion. Additional tests cover peripheral confinement, fade/wrap boundaries, stationary signals, mode transitions, frame gaps, immediate stop, contrast fallback, and corrupted settings.

API references: [MDN motion permissions](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static), [MDN orientation events](https://developer.mozilla.org/en-US/docs/Web/API/Device_orientation_events/Detecting_device_orientation), and [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees/).

## Final validation update

Optional text avoidance now protects line regions and notes inside Reading without changing dot paths. Smart Contrast uses relative luminance, a nominal 3:1 core opacity target on known solid surfaces, and fade-through colour changes. Intentional fades and unknown surfaces remain exceptions. Calibration resets on source/orientation changes and suspension; disconnected samples cannot queue for replay.

See [the release report](RELEASE_READINESS.md) for implementation, security/performance review and evidence boundaries, and [the physical test procedure](MANUAL_TESTING.md) for the four required phone/display combinations. None is marked physically verified.

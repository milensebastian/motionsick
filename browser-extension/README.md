# Motion Sickness — a Comfort Zone extension

Motion Sickness renders phone-driven peripheral cues inside supported webpages. It is separate from the browser dashboard and the Tauri desktop companion. Each display owns its own authenticated session; tabs share one extension-level connection. Turn off native desktop cues when using the extension to avoid doubled visuals.

## Build and install

From the `comfort-zone` project directory:

```sh
npm ci
npm run extension:build
```

Chrome and Edge use `browser-extension/dist/chrome`. Chrome requires version 116 or later; use a current browser. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge, enable Developer mode, choose **Load unpacked**, and select that directory (the one containing `manifest.json`). Pin **Motion Sickness** to the toolbar.

`browser-extension/dist/firefox` is an experimental Firefox MV3 build using nonpersistent background scripts rather than Chromium's service worker. To test, use Firefox 140+ and `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select its `manifest.json`. Temporary installations disappear on browser restart. Building these files does not establish Firefox compatibility; see the verification report for actual evidence. Permanent Firefox distribution needs Mozilla signing and store review.

## Pair and use

1. The default hosted relay is https://motionsick.onrender.com. No local server or tunnel is needed to use it. It can take about a minute to wake on the free plan. To use your own relay instead, update and restart your existing Comfort Zone relay with this code. A previous relay without `/api/extension/sessions` cannot pair the extension. For local hosting run `npm run build`, then `npm start`; expose port 3001 through your HTTPS tunnel and use its **public HTTPS forwarding origin**, not its inspection URL. A hosted relay works without a development server on each user's computer.
2. Open the extension. The hosted relay is prefilled; change the HTTPS origin only when using your own relay. Choose **Pair phone / Generate QR** and allow access to that specific relay. The address is remembered locally. Scan the QR with your phone, open Safari/Chrome directly, and enable motion sensors.
3. Choose **Enable webpage overlays** and approve optional webpage access. This permission lets the extension inject its canvas into ordinary HTTP/HTTPS pages. It does not start motion.
4. Hold the phone still, click **Calibrate**, wait for 40 readings, and click **Start / Resume**. Change tabs normally. There is no new session per tab.
5. Stop from the popup, press Escape on a supported webpage, or use Alt+Shift+X if the browser assigned that shortcut. Check the browser's extension-shortcut settings if it conflicts. **Disable webpage overlays** also stops cues and unregisters future content-script injection.

Keep the phone page visible and unlocked. The browser may pause sensors when you switch tabs, minimize, lock or leave it. Wake Lock is best effort and does not prevent termination. Returning from suspension explicitly asks you to enable sensors again, recalibrate and Resume. Closing the phone browser terminates JavaScript and stops streaming. No browser extension can change that phone limitation.

## Recovery and lifetime

Existing credentials are reused during temporary Socket.IO interruption only while valid. Calibration is cleared on interruption, stale samples or suspension, and cues never restart automatically. A dropped transport cannot buffer sensor samples for replay. Phone reconnect safely resets sequence acceptance; old sockets are rejected by the relay.

The background owns one Socket.IO client and uses the existing `DesktopMotion` controller / `MotionFilter`. Content scripts reuse the original React `Cues`, `CueEngine` and CSS contrast code. No motion calculation is copied. One active tab in the last-focused browser window receives active frames. Other injected tabs stay blank.

Chromium 116+ can retain a worker while WebSocket traffic is active, but it may still terminate it. Each canvas requires fresh numbered frames and expires after 1.2 seconds (checked every 200 ms while the page runs). Loss of the port, hiding the page or Stop removes the React root/canvas and disposes renderer observers/RAF. A restarted worker restores only a valid credential from trusted **session** storage and always starts uncalibrated/off. Browser restart clears that credential; generate a fresh QR. No session token is saved to persistent local storage or sent to content scripts. Firefox uses the corresponding event-page build and remains subject to its own lifecycle limits.

## Permissions and privacy

Required: `storage` for local appearance/address preferences and trusted session credentials; `scripting` for the isolated content script. Optional: access to the configured relay, then HTTP/HTTPS webpage access when you explicitly enable overlays. The broader webpage grant is required by this implementation to follow tab changes across sites; you can decline it or revoke it in browser settings. Removing permissions stops/disconnects the extension.

No history, cookies, downloads, clipboard, screen capture, microphone or camera permission is requested. There is no analytics. Local CSS colour sampling is used only to draw contrast; page text, DOM, URLs, screenshots and browsing history are not transmitted. The relay receives live motion data and connection metadata, as in the existing product. The content script gets only cue vectors, appearance settings and a short frame lease, never pairing credentials.

## Limits

- Cues stay inside webpage viewports. Use the native companion for other desktop applications.
- Browser internal pages, extension stores, privileged documents, built-in PDF viewers and some restricted pages cannot run content scripts. Fullscreen/top-layer elements and site CSS may obscure the overlay. No bypass is attempted.
- Automatic contrast samples solid local CSS backgrounds. Unknown images/video/gradients and cross-origin content use outlined white. Arbitrary-page contrast is not guaranteed. The extension does not perform text detection or OCR.
- Closing the popup keeps the background connection, subject to browser lifecycle restrictions. Stopping a worker, disabling the extension or suspending a page may delay timer execution; reopening requires fresh data and calibration.
- This is experimental assistance, not medical treatment or demonstrated symptom reduction.

## Tests

```sh
npm test
npm run extension:build
npx playwright install chromium
npm run extension:test:browser
```

On this workspace, set `PLAYWRIGHT_BROWSERS_PATH` to `.tools/playwright` to use its local test browser. Automated browser tests use an isolated profile and synthetic sensor readings. The lifecycle test copies the package and adds already-granted host permissions to its **test-only manifest** to avoid permission prompts; distributed manifests retain optional permissions. A second test loads the unmodified package and checks that access is ungranted and Start disabled. These are not human permission-dialog or physical-phone passes.

See [EXTENSION_TESTING.md](../EXTENSION_TESTING.md) and [EXTENSION_RELEASE_REPORT.md](../EXTENSION_RELEASE_REPORT.md) for evidence and pending acceptance work.

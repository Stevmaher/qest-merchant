# Mobile additions, v1.3.0

## Delivered in this test build

- Native Android splash no longer stretches a square bitmap to the screen. It uses a centered 120dp square vector on a solid ivory background. Orientation/density bitmap overrides are removed. Android 12+ launch icon/background attributes are set as well. The web logo keeps its intrinsic aspect ratio at 19.5:9 and 20:9 phone viewport tests.
- WhatsApp reminder review shows the customer, remaining amount and due date in an editable Arabic message. The merchant reviews it and opens WhatsApp, then sends manually. Demo numbers cannot be messaged. This is NOT automated or scheduled sending.
- Read-only customer portal preview, filtered to the selected customer's contracts, unsuperseded installments and receipts. No merchant notes or national ID. This is a LOCAL preview, not an externally shareable link. The UI explicitly disables real sharing until a backend exists. No financial data is embedded in URLs.
- Local demo ledger persists on this device and supports collections offline, including reloading the app and reopening the demo. Logout closes the session but keeps this explicitly labeled demo ledger. Starting the empty demo replaces it. Browser storage can be cleared or evicted, so keep JSON backups. No real-account customer data is stored by this module.
- Account-bound outbox transport implemented and unit-tested for stable request IDs, retry payload integrity, owner matching, network failures and conflicts. It is deliberately NOT connected to live financial writes until hosted acceptance tests pass.
- Native Android Classic Bluetooth SPP ESC/POS printer plugin: lists already paired devices, requests Android 12+ connection permission, lets the user choose a device and 58/80mm width, renders Arabic receipts with Android Canvas, then sends raster ESC/POS bytes. No discovery/location permission, no background printing, no automatic retry. The UI says transmitted bytes do not prove paper output. Recheck paper before retrying to avoid duplicate receipts.
- Web browser uses ordinary printing. Web Bluetooth does not expose Classic SPP; BLE printers require vendor-specific services and are not supported by an invented generic fallback.

## Not complete for production

1. Automatic WhatsApp reminders need a Business API provider, verified business/number, approved templates, customer opt-in, job scheduling, delivery logs and approved charges. There is no unattended message sender in this build.
2. Customer links need a hosted backend with high-entropy revocable scoped tokens, expiry/rate limits and RLS-safe read-only responses. A plain customer ID is not an access token. Cross-device sharing is not enabled.
3. Real account offline sync needs hosted Supabase acceptance: multiple devices, stale balances, receipt numbering, contract schedule changes, overpayment conflicts, idempotency, retry after partial failure, session/account switches, local encryption/consent and logout cleanup. The provided outbox is a transport building block, not a claim these tests passed. Real account financial actions remain online-only.
4. Printer code builds into the APK but no physical printer has been connected. Classic SPP/ESC-POS compatibility, paper width, Arabic raster output, connection failures and Android permission flows require device testing. BLE is unsupported.
5. Real Supabase authentication, email/recovery callbacks and hosted API acceptance remain unperformed.

Original schema names and financial formulas are unchanged. The offline persistence added here is for the demo only. Do not use it as a trusted offline ledger for real money yet.

## Tests

`npm test` runs 16 groups. `npm run test:ui` checks the existing workflows. After production build, `node tests/mobile-features-ui.mjs` checks reminder review, portal read-only restrictions, offline collection persistence across reload and logo aspect ratios at 360x780, 360x800, 412x915 and desktop. PWA install/standalone checks remain in `npm run test:pwa`.

The Android launch drawable is native, not a CSS image. Browser screenshots cannot by themselves prove the Android splash result. Native build verification and any emulator/device checks are reported separately.

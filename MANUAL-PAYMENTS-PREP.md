# Manual payment release, 22 November 2026

The owner approved continued implementation, final prices 149/1490 EGP, activation-day start with extension after current expiry, no automatic renewal, receipt deletion after 90 days, and rejection without an automatic-refund promise. He then explicitly approved opening sales. Support is waadpro@mail.instinct.com.

## Release status
Migrations 014 through 017 are installed. The private bucket and upload/cleanup functions are installed. The server flags and approved receiving configuration are enabled. The frontend release is in progress until independently verified live. No real payment was made in testing, and no new APK is included.

## Actual platform verification
A temporary protected release check created synthetic owner/foreign-owner/staff accounts, generated test sessions without enabling password email login or sending messages, uploaded one synthetic PNG, and checked actual API behavior. It confirmed server price snapshots, owner isolation, pending status with no entitlement change, actual signed download bytes, denial of other-owner/staff/public links and overwrite attempts, and denial of merchant self-activation. It then aged the image past 90 days, called actual cleanup, and confirmed the pending image was removed while its request remained. All synthetic accounts, files and requests were removed. Temporary test helpers/functions are removed after verification.

## Security and operation
Owners only access their own requests; staff cannot use payment RPCs or view receipts. Admin approval requires actual-funds confirmation, exact amount and reconciled reference, then writes approval, entitlement and review in one database transaction. Retry IDs and normalized transfer uniqueness prevent duplicate activation. Images are private immutable objects. Authenticated upload checks body length, PNG/JPEG/WebP signatures and declared type before a service-only validation mark. Signature checks are not full decoding or antivirus. Signed image downloads last 60 seconds. No service keys are in browser code. API/private image traffic is excluded from offline caching.

The cleanup function is protected by an independent random server secret. Its plaintext is stored encrypted in the project's vault and read only by the scheduler; the public settings table holds a SHA-256 verifier. The hourly scheduler runs at minute 23, and all images are selected for removal after 90 days from upload, even for pending requests. Only Storage API deletion is used, followed by deletion-audit bookkeeping. The unapproved 24-hour orphan retention proposal was dropped. Transaction/request/review records remain after image deletion.

## Remaining limits
No promised review SLA, automatic refund, card payment or automatic renewal. The seller must still ensure commercial-use, registration and tax compliance for his own business. The app does not claim that a manual transfer exempts him. The public support and policy pages describe actual service behavior, not a registered company or legal advice.

## Verification commands
`npm test`, `node tests/manual-implementation-ui.mjs`, `node tests/manual-preview-ui.mjs`, `node tests/pro-plans-ui.mjs`, `node tests/premium-ui.mjs`, and `npm run build`.

The test fixture under `tests/fixtures/manual-flow.html` is development-only mocked state, not part of production. The original disabled development preview is retained separately. Live receiving identifiers come from server config, never a production hard-coded frontend module.

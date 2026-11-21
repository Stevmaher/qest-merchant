# v2.0.1: separate founder dashboard

Founder administration has moved to the standalone `/admin.html` entry on the website. It is not linked in the merchant app and its code is not included in the Android merchant-only build. Google OAuth returns to that exact page. The server still checks the immutable founder UUID before returning merchant lists/stats or allowing subscription/access changes. A guessed URL is not authorization. Non-founders see an access-denied page without admin data. No new financial or ledger access is granted by this move.

Dashboard: merchant search and access/Pro filters, aggregate counters, manual refresh timestamp, subscription controls and suspend/restore controls. Existing transactionally tested server guards remain unchanged. All control changes require a review form and reason. No automatic refresh or continuous monitoring is claimed.

Local dashboard tests cover signed-out/non-founder/founder views, no admin fetch for rejected users, filters, cancel and 320/390px widths. APK build excludes admin HTML/JS. Older notes describing an in-app founder panel are superseded by this update.

# Waad v2: hosted pilot backend

## Current release scope

React + Vite + Tailwind, Supabase Auth + Postgres. Arabic RTL. The separate `waad` Supabase project is `swvocvxtwjumbymcdtbx`, on the free plan, created in the user's existing account. No other project was changed.

The client contains only a publishable API key. Database passwords and privileged API keys must never be put in VITE variables, source, APKs or browser storage. The original table names, rounding, installment schedule and cash formulas remain unchanged.

Google-only signup is enabled at Supabase, with the Email provider, Phone, anonymous sign-in and manual linking disabled. Google OAuth audience is In production. The founder completed real web OAuth on the original immutable UUID, linked to its existing account. The free Pages homepage is verified in Search Console by an HTML tag that must stay in index.html. Brand-name/logo verification is separate and has not been completed; consent can still show the Supabase hostname.

A synthetic Google-provider merchant passed hosted transactional default-plan, isolation and forged-role tests, then was rolled back. A real first-time OAuth signup by a second person has not been tested because no second Google account was available. Do not claim that narrower backend test proves Google's new-user callback. Email/password login is no longer offered or enabled. The founder uses Google.

Android Google login now opens an external browser and returns to `app.waad.ledger://auth/callback`, then exchanges the authorization code using the app's PKCE verifier. No access token is accepted from a deep link. Warm/cold launch handlers and the exact Supabase redirect are configured. The APK compiles, but real installed-device Google completion remains untested. This is a test APK and an early pilot, not a paid launch.

## Database installation

On a fresh project: apply `sql/schema.sql`, then `sql/003-live-staff.sql`, then `sql/005-platform-subscriptions.sql`. The deployed project additionally applies `sql/007-bind-founder.sql`; it contains this project's approved founder UUID and must not be blindly reused for a different owner. Do not also run 002 on a fresh database: it is already included in schema.sql. Existing v1.4 projects apply only the new 003 and 005 migrations after backup.

The deployed project also applies 009-founder-stats.sql, which exposes aggregate counts only to the immutable founder account. Migration010 checks founder access and rejection of another user and anonymous calls. Migration011 adds account suspension and migration012 tests it. Migration013 tests synthetic Google-provider defaults and isolation. Migration008 separately checks the founder binding. All public tables have RLS. Financial writes use authorized SECURITY DEFINER RPCs with fixed search paths, row locks and stable request IDs. Base financial tables do not grant direct writes to authenticated users. Merchant plan fields cannot be changed through merchant settings.

Collectors join by an invitation to their confirmed Auth email and explicitly accept it. They receive only a collection projection: customer name/phone, contract item/status and current installments. They do not receive private customer notes, total contract pricing, payment history or backups. The server rejects owner-only operations even if a modified client calls them. Payment actor IDs come from auth.uid(), not a submitted role. Revocation takes effect on the next request.

The app refreshes while visible every 30 seconds, on focus and after writes. Other devices see new committed data on their next refresh. It does not promise instant realtime updates. Live financial operations require a connection. Demo data stays local and is not uploaded automatically; demo storage and real accounts remain separate. Offline financial outbox writes remain disabled until end-to-end transport acceptance is complete.

## Manual subscriptions

`platform_admins` is a locked table, not user metadata. Migration007 now binds the established immutable founder Auth UUID directly. The claim RPC only checks that binding and no longer assigns administration by email. Other users cannot claim administration, list merchants or change subscriptions. The founder's in-app settings contain the merchant list and activation/extension/downgrade form. Each change has a stable request ID and a server actor audit record.

`pro_until` is checked by the database against its own clock. An expired Pro account falls back to the 10-active-contract creation limit without deleting existing data. Payment screenshots never activate a plan. No gateway, webhook or automatic renewal is implemented.

Payment destination variables are intentionally blank in `.env.example`: VITE_INSTAPAY_HANDLE, VITE_VODAFONE_CASH_NUMBER, VITE_SUPPORT_EMAIL. Publish only the owner's approved details. Final EGP prices and refund promises are not yet approved. Never claim that bank/wallet transfers have no fees.

## Verification performed November 21, 2026

- 20 local automated test groups pass, including a Postgres-compatible staff authorization suite.
- Hosted Postgres SQL acceptance: tenant isolation, rejected forged metadata, collector redaction, rejected owner-only operations, actor audit, payment idempotency, revocation, anonymous denial, RLS everywhere.
- Hosted subscription acceptance: founder-only binding, no merchant self-upgrade, rejected changed retries, single audit entry, expired entitlement denied. Synthetic identities and financial data were enclosed in transactions and rolled back.
- Direct database checks used encrypted TLS with Supabase's downloaded CA and hostname verification, not certificate bypass.
- SSL enforcement was enabled for incoming Postgres connections.
- Demo UI regression: collection, contract create, ledger, settings, partial payments and responsive layouts at 320, 390 and 1440px. Pricing and collector UI checks at 390 and 1440px.
- npm audit reported no vulnerabilities at build time. This is not a guarantee that the app has no vulnerabilities.

## Still required before inviting pilot merchants

1. Observe the first real new-merchant Google signup and installed Android Google round trip. The founder web callback and synthetic backend acceptance already passed, but are not substitutes for these paths. The superseded manual-password design is historical, not an active dependency.
2. Founder login and founder subscription-admin visibility have been verified on the hosted app. Complete two-device financial sync, collector and account-switching acceptance. Local/demo screenshots are not proof of those paths.
3. Verify the final hosted release and new APK against the delivered source. Do not call a pending deployment ready.
4. Configure and approve payment destinations, support contact and prices.
5. The legal routes `#/terms`, `#/privacy`, `#/refunds` are visibly marked drafts. They need seller identity, contact, address if applicable, retention/deletion process, refund terms and review before paid sales.
6. Pilot feedback and independent security review are recommended before handling sensitive real customer data. Consider MFA for founder administration, a backup/restore drill, abuse controls and observability before wider rollout.

## Deliberate limits

No automatic WhatsApp sending, no external customer-portal tokens, no BLE printer support, no physical-printer acceptance, no offline financial writes, no payment gateway, no guaranteed uptime or zero-vulnerability claim. Real first-time merchant OAuth and installed native onboarding acceptance is incomplete. Founder account suspension is enforced in database policies and RPC authorization, inherits to active collectors, and was tested transactionally. It takes effect at the next request, does not delete records or change subscription dates, and cannot erase data already downloaded or photographed. The app clears its displayed data on the next disabled-account refresh response. The founder cannot suspend the platform-admin account. These limits must remain visible in release notes until the relevant work is verified.

# Waad v2: hosted pilot backend

## Current release scope

React + Vite + Tailwind, Supabase Auth + Postgres. Arabic RTL. The separate `waad` Supabase project is `swvocvxtwjumbymcdtbx`, on the free plan, created in the user's existing account. No other project was changed.

The client contains only a publishable API key. Database passwords and privileged API keys must never be put in VITE variables, source, APKs or browser storage. The original table names, rounding, installment schedule and cash formulas remain unchanged.

Public self-signup is closed. The owner selected merchant self-registration with Google, replacing the earlier manual-password proposal. Google OAuth is configured in Testing mode for the founder test account; real callback acceptance is still pending. The web UI offers Google and existing-password login only, with no Email signup or automatic recovery promise. Native APK Google login is disabled until its return flow is implemented. This is a private pilot, not a public paid launch. Custom SMTP has not been configured. The founder's app account is separate from the Supabase dashboard account.

## Database installation

On a fresh project: apply `sql/schema.sql`, then `sql/003-live-staff.sql`, then `sql/005-platform-subscriptions.sql`. The deployed project additionally applies `sql/007-bind-founder.sql`; it contains this project's approved founder UUID and must not be blindly reused for a different owner. Do not also run 002 on a fresh database: it is already included in schema.sql. Existing v1.4 projects apply only the new 003 and 005 migrations after backup.

The deployed project also applies 009-founder-stats.sql, which exposes aggregate counts only to the immutable founder account. Migration010 checks founder access and rejection of another user and anonymous calls. Migration008 separately checks the founder binding. All public tables have RLS. Financial writes use authorized SECURITY DEFINER RPCs with fixed search paths, row locks and stable request IDs. Base financial tables do not grant direct writes to authenticated users. Merchant plan fields cannot be changed through merchant settings.

Collectors join by an invitation to their confirmed Auth email and explicitly accept it. They receive only a collection projection: customer name/phone, contract item/status and current installments. They do not receive private customer notes, total contract pricing, payment history or backups. The server rejects owner-only operations even if a modified client calls them. Payment actor IDs come from auth.uid(), not a submitted role. Revocation takes effect on the next request.

The app refreshes while visible every 30 seconds, on focus and after writes. Other devices see new committed data on their next refresh. It does not promise instant realtime updates. Live financial operations require a connection. Demo data stays local and is not uploaded automatically; demo storage and real accounts remain separate. Offline financial outbox writes remain disabled until end-to-end transport acceptance is complete.

## Manual subscriptions

`platform_admins` is a locked table, not user metadata. Migration007 now binds the established immutable founder Auth UUID directly. The claim RPC only checks that binding and no longer assigns administration by email. Other users cannot claim administration, list merchants or change subscriptions. The founder's in-app settings contain the merchant list and activation/extension/downgrade form. Each change has a stable request ID and a server actor audit record.

`pro_until` is checked by the database against its own clock. An expired Pro account falls back to the 10-active-contract creation limit without deleting existing data. Payment screenshots never activate a plan. No gateway, webhook or automatic renewal is implemented.

Payment destination variables are intentionally blank in `.env.example`: VITE_INSTAPAY_HANDLE, VITE_VODAFONE_CASH_NUMBER, VITE_SUPPORT_EMAIL. Publish only the owner's approved details. Final EGP prices and refund promises are not yet approved. Never claim that bank/wallet transfers have no fees.

## Verification performed November 21, 2026

- 19 local automated test groups pass, including a Postgres-compatible staff authorization suite.
- Hosted Postgres SQL acceptance: tenant isolation, rejected forged metadata, collector redaction, rejected owner-only operations, actor audit, payment idempotency, revocation, anonymous denial, RLS everywhere.
- Hosted subscription acceptance: founder-only binding, no merchant self-upgrade, rejected changed retries, single audit entry, expired entitlement denied. Synthetic identities and financial data were enclosed in transactions and rolled back.
- Direct database checks used encrypted TLS with Supabase's downloaded CA and hostname verification, not certificate bypass.
- SSL enforcement was enabled for incoming Postgres connections.
- Demo UI regression: collection, contract create, ledger, settings, partial payments and responsive layouts at 320, 390 and 1440px. Pricing and collector UI checks at 390 and 1440px.
- npm audit reported no vulnerabilities at build time. This is not a guarantee that the app has no vulnerabilities.

## Still required before inviting pilot merchants

1. Complete real Google OAuth callback acceptance, preserve the founder UUID, then test controlled new-merchant signup and enforce Google-only signup on the server. Email signup must not rely on hidden UI alone. Public signup stays off until these checks pass. The superseded manual-password design is historical, not an active dependency.
2. Founder login and founder subscription-admin visibility have been verified on the hosted app. Complete two-device financial sync, collector and account-switching acceptance. Local/demo screenshots are not proof of those paths.
3. Verify the final hosted release and new APK against the delivered source. Do not call a pending deployment ready.
4. Configure and approve payment destinations, support contact and prices.
5. The legal routes `#/terms`, `#/privacy`, `#/refunds` are visibly marked drafts. They need seller identity, contact, address if applicable, retention/deletion process, refund terms and review before paid sales.
6. Pilot feedback and independent security review are recommended before handling sensitive real customer data. Consider MFA for founder administration, a backup/restore drill, abuse controls and observability before wider rollout.

## Deliberate limits

No automatic WhatsApp sending, no external customer-portal tokens, no BLE printer support, no physical-printer acceptance, no offline financial writes, no payment gateway, no guaranteed uptime or zero-vulnerability claim. Google web and native onboarding acceptance is incomplete. Founder account deactivation still needs a database-wide authorization guard and tests. These limits must remain visible in release notes until the relevant work is verified.

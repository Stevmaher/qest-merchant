# Closed-pilot account provisioning: implementation design

Status: historical design, paused November 21, 2026 after the owner chose merchant self-registration with Google instead. No provisioning endpoint or forced-change gate is deployed. This document is not an execution plan. Do not invite merchants until Google signup acceptance passes.

## Confirmed foundation

- Public signup is disabled at Supabase, not merely hidden in React.
- Founder successfully signed into the actual hosted app.
- Migration007 binds administration to the established immutable founder Auth UUID. The claim RPC no longer grants by email. Migration008 checks founder access, another UUID rejection and anonymous execution denial transactionally.
- Supabase Edge Functions provides server-injected privileged credentials. No privileged key needs to enter the browser or repo.

## Required boundary

An Edge Function must validate the bearer with the Auth server, then query the database's is_platform_admin using the caller's JWT. Never trust a client-submitted role, email, user_metadata, target owner, or successful CORS check as authentication. CORS may allow the exact deployed origin and Capacitor origin but must not be the authorization boundary.

Administrative actions: create merchant account, reset an existing non-founder account. Block changing or resetting the platform founder through this endpoint. Validate email, shop label, target UUID and bounded request body. Limit administration rate and record actor, target, operation and request ID, without storing credentials in audit logs. Do not permit caller-chosen roles, plans, app_metadata or arbitrary Auth attributes.

Temporary passwords must be generated with cryptographic randomness inside the service, disclosed only once to the authenticated founder with no-store response headers and no URL/query parameters, and never written to console logs, analytics, audit notes or localStorage. The app's founder workflow can show them for the founder to deliver manually. This is an app feature, not permission for the assistant to disclose credentials in conversations.

## First-password-change gate

A UI-only modal is insufficient. Add a locked credential-state table with RLS and no authenticated direct writes. All merchant data reads and financial RPCs must fail until the gate is satisfied. Apply the gate to direct merchant settings updates and selects too. A service-only status setter is not an authenticated RPC.

A robust implementation needs a real distinction between a password set by an administrator and one set by the merchant, plus an enforced cutoff for pre-reset sessions. User-editable metadata is unacceptable. JWT app_metadata alone is stale and is not enough either. Check current server-side credential state on each data request.

Potential design: keep a temporary-password hash fingerprint and reset epoch in the locked table, compare against auth.users' current password hash, and require the caller's actual session to have been created after the reset epoch. The actual password hash must never leave the database. Password-change status may become unlocked only after successful change from the known temporary password. Establish and test how Auth password updates and active-session revocation behave before adopting this design. Do not make direct undocumented edits to Auth's internal schema to shortcut the problem.

A service implementation must handle partial failures fail-closed: first lock access, then perform the Auth operation, then save its state before returning any temporary password. A failed reset remains locked and recoverable. Avoid automatic retry of create/reset requests with a different password. Stable request IDs and an operation state machine must prevent duplicate accounts and ambiguous reset success; lost one-time credentials need an explicit new reset, not retrieval of logged secrets.

## Acceptance before deployment

- Anonymous, ordinary merchant, collector and forged metadata cannot create or reset anyone.
- Founder cannot target the platform founder or bypass the audited action form.
- New and reset merchants cannot read tables, export, pay, create contracts or edit settings before changing the password, even with modified clients.
- Changing only user_metadata or replaying an old JWT cannot clear the requirement.
- Pre-reset sessions stay denied after the new password is set; a valid post-reset session works.
- Expired/invalid tokens, wrong current passwords and cross-target parameters fail closed.
- Same-request retries do not produce a second account or silently rotate credentials again.
- Partial failure never exposes an unlocked account with an unknown password.
- Tests assert no secrets in logs, errors, source, APK, storage or URLs.
- Verify actual hosted merchant creation/login/change/reset UX, then remove synthetic test identities through the supported admin route and confirm no data remained.

## Current open engineering question

Confirm a supported Auth route for revoking pre-reset sessions, and the exact password-change semantics. Do not claim manual onboarding is ready until this is resolved and tested. The live UI currently offers founder subscription management only.

# WH Store — Security Summary & Verification Walkthrough

## Security Summary

- **Unauthenticated Admin API Lockdown**: All `/api/admin/*` endpoints strictly require `requireAuth` + role verification (`requireRole`), accepting either signed `whadm.` HMAC-SHA256 admin session tokens (held only in React memory, never `localStorage`) or Firebase ID tokens validated against an explicit email allowlist (`authorized_emails`).
- **Uniform Access Password & 3-Device Slot Enforcement**:
  - Replaced plaintext PINs with per-user salted `scrypt` password hashes persisted in Cloud SQL (`store_settings.admin_password_hash`), with optional `ADMIN_ACCESS_PASSWORD` environment override, ensuring identical password behavior across every domain/URL.
  - Enforced a strict maximum of **3 device slots** (`authorized_devices` slots `1..3`) with `WebAuthn` Face ID / Biometria binding and instant revocation/replacement from Settings.
- **Public Endpoint Hardening**: Removed unauthenticated product creation from `/api/public/whatsapp-intent`; removed `authorizedEmails` from public storefront `StoreSettings` state/sync; added per-IP sliding-window rate limiting on login/bootstrap/WebAuthn verification endpoints.
- **Supabase Row Level Security (RLS) Audit & Remediation Script**:
  - Live probe against Supabase confirmed unauthenticated `anon` read exposure on `store_settings` (leaking legacy `admin_pin` and `authorized_emails`), `orders`, and `customers`, plus permissive write behavior on `PATCH` probes.
  - Created `supabase/rls_hardening.sql` to lock down `store_settings` columns, restrict `orders` and `customers` strictly to authenticated WH Store admins, and restrict catalog writes to authenticated admins while keeping public catalog browsing functional.

## PoC Verification

- **Unit & Security Integration Tests (`tests/pricing-security.test.ts`)**: Executed via `npx tsx --test tests/pricing-security.test.ts` verifying `calculateSuggestedPrice`, `scryptSync` password verification, HMAC-SHA256 `whadm.` token signature/tamper rejection, `parseAuthorizedEmails`, `sanitizeDeviceId`, and `checkAuthRateLimit`.
- **Architecture Contract (`scripts/check-arch-contract.mjs`)**: Verified zero client imports of `src/db`, `src/server`, private env secrets, or hardcoded PINs, and zero `/api/admin/` calls in public catalog components.
- **Live HTTP Endpoint Verification**: Verified `/api/admin/dashboard` unauthenticated returns `401 Unauthorized`, `/api/auth/admin-status` returns safe boolean/device-slot metadata (`maxDevices: 3`) without exposing secrets or hashes, and `/api/public/catalog` returns `200 OK`.

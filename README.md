# STORE AI

Mobile-first game marketplace starter built with React + Vite. Includes a responsive storefront, developer submission form, approval queue, game detail view and PWA install manifest.

## Run locally
- Install Node.js 18+
- Run `npm install`
- Run `npm run dev`
- Build with `npm run build`

## Current starter behavior
- Demo game listings are marked as samples.
- Developer submissions are stored in the current browser's localStorage.
- Admin demo code: `STOREAI-DEMO`.
- Admin approval changes visibility in that browser only.
- Download links open the submitted URL.

## Important before public launch
This repository is a front-end starter, not a production-ready APK distribution service. Local browser storage and a client-side demo code are not secure. Before accepting public uploads, implement server-side authentication/roles, a database with row-level security, private object storage, APK file size/type validation, malware scanning, abuse reporting, moderation audit logs, rate limiting, and legal/privacy/terms workflows. Never trust client-side approval state. APK signing, Android packaging, Play distribution, and secure download hosting require separate release configuration. Do not promise developer earnings until payment provider onboarding, identity/tax verification, payout rules, and applicable legal compliance are complete.

## Suggested free-tier backend
Supabase Auth + Postgres + Storage can be connected using project environment variables and strict Row Level Security policies. Do not put service-role secrets in browser code.

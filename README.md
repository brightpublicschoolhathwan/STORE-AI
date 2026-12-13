# STORE AI

Mobile-first game marketplace starter built with React + Vite. Includes a responsive storefront, developer submission form, approval queue, game detail view and PWA install manifest.

## Run locally
- Install Node.js 18+
- Run `npm install`
- Copy `.env.example` to `.env.local` and add the Supabase project URL and anon/public key.
- Run `npm run dev`
- Build with `npm run build`

## Backend foundation added
- Optional Supabase client configuration is in `src/lib/supabase.js`.
- Database tables, signup profile trigger, role checks, Row Level Security and private APK storage bucket policies are in `supabase/schema.sql`.
- Run that SQL in the Supabase SQL Editor after creating a project.
- Create an account through Supabase Auth, then assign the first admin role manually in SQL using the account UUID (instructions are commented at the bottom of the schema).
- Keep the bucket private. Use authenticated, short-lived signed download links after approval.

## Current UI status
The current React screens still use browser localStorage for their demo submission and approval flow. The Supabase schema/client are groundwork and are not yet wired into those screens. Do not treat the client-side demo admin code as secure or expose the demo UI publicly as a real moderation system.

## Before public launch
Wire the UI to Supabase Auth, database and private storage; enforce approval and admin actions server-side; add server-side APK inspection/malware scanning, abuse reporting, moderation audit logs, rate limiting, privacy/terms pages, and operational monitoring. Validate Android package signatures and files before distribution. A signed Android APK/AAB and Play Store release require separate Android build, signing, policy and release steps. Developer payouts must not be advertised until payment provider onboarding, age/identity/tax checks, payout terms and legal compliance are complete.

Never put a Supabase service_role key in frontend environment variables or browser code. The anon key is intended for client use only when RLS is correctly configured.

# STORE AI

Mobile-first game marketplace built with React + Vite. Includes a responsive storefront, Supabase email authentication, developer submissions, admin review and a PWA install manifest.

## Local setup
1. Install Node.js 18+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.
5. Run `npm run dev`; build with `npm run build`.

For the deployed site, add those same two variables in the hosting provider's environment-variable settings and redeploy. Never commit `.env.local` or secret keys.

## Supabase setup
1. Create a Supabase project.
2. Open **SQL Editor** and run the complete file `supabase/schema.sql`.
3. In **Authentication → Providers**, enable Email. For easier testing you may disable email confirmation; for public launch keep confirmation enabled and configure the email provider.
4. In **Project Settings → API**, copy the Project URL and the publishable/anon client key into the two frontend environment variables above.
5. Create your account through STORE AI's Sign in → Create account screen.
6. To grant the first administrator, open **Authentication → Users**, copy that account's UUID, then run in SQL Editor:
   `update public.profiles set role = 'admin' where id = 'PASTE-ACCOUNT-UUID-HERE';`
7. Sign out and sign back in, then open Admin to review submissions.

The database Row Level Security policies control which game rows are visible and who can approve submissions. New signups receive the developer role; users cannot grant themselves admin access.

## Current limitations
- The app currently accepts a hosted download URL; direct APK upload is not yet available in the UI.
- The private `game-builds` storage bucket and signed-download support are groundwork for later APK upload integration.
- Demo sample games are illustrative listings and do not have real downloads.
- Downloads are not yet counted by a trusted server-side counter.
- A PWA can be installed from a supported browser. A signed Android APK/AAB requires a separate native wrapper/build, signing and device testing.
- Before public launch, add file inspection/malware scanning, abuse reporting, moderation audit logs, rate limiting, privacy/terms pages and operational monitoring.

## Security
The publishable/anon key is designed for browser use when Row Level Security is enabled. Never put a Supabase `service_role` or secret key in frontend code, GitHub, or Android app resources. Never share database passwords.
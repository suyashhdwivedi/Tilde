# ~tilde for Windows · Account setup

Google is the only sign-in option. Guests can practice offline. The configured release uses the existing Tilde project.

## 1. Connect a dedicated Supabase project

1. Create a [Supabase project](https://supabase.com/dashboard/new). Keep the database password private.
2. In SQL Editor, run the supplied `setup.sql`. It creates an append-only table for completed lessons. Row-level security restricts reads and inserts to the authenticated owner. On a fresh project, run the SQL files under `migrations/` once in numeric order. Execute each file as a single transaction. On an existing project with both the payload limit and upload quota, apply only `003_validate.sql`. It enforces the current lesson format on new writes and keeps old records.
3. In Connect or Project Settings → API Keys, copy the project URL and **publishable** key into `supabase.json`. Use a URL like `https://abcdefghijklmnopqrst.supabase.co` without a trailing slash and a key starting with `sb_publishable_`. Both are included in the client builds. Never put an OAuth secret, database password, secret key or service role key there.
4. In Authentication → URL Configuration, add the exact Windows callback `http://127.0.0.1:47853/tilde/` to your redirect allowlist. The app opens the default browser and exchanges a one-time code using PKCE.

## 2. Enable Google only

In Authentication → Sign In / Providers, disable the Email provider and leave Google enabled. Keep new user registration enabled for first-time Google users.


In Supabase Authentication → Providers → Google, copy the provider callback URL. In [Google Cloud](https://console.cloud.google.com/auth/clients), configure your app branding and audience, then create a Web application OAuth client. Add the Supabase callback as an authorized redirect URI, normally `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Put the Google client ID and client secret in Supabase's Google provider settings only. Enable the provider. Add test users while in testing mode. See [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

## Build and verify

Use the Windows executable to test sign-in. Local HTML files run in guest mode. Keep anonymous sign-ins disabled on your dedicated Supabase project.

Follow the Windows build instructions in README.md. Test Google sign-in and sign-out, guest practice and lesson sync.

## Data and maintenance

New account lessons sync scores, letter counts, completion times, chart samples and the practice passage for replay. Raw keystrokes are excluded. Guest history is never imported. The app keeps a local per-account cache after sign-out. On a shared device use a separate browser or Windows profile. Sign out after sync completes. Deleting a user from Supabase removes their server lessons by foreign key cascade. A local copy can remain. Update your privacy notice before launch.

Run `node test.cjs` for offline tests.

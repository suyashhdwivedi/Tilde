# Optional Google sign-in

Use a dedicated Supabase project. Leaving both fields of supabase.json empty builds a guest-only app. For an independent service use your own provider credentials, operator details, legal notices and controls. Never ship an admin or OAuth secret.

1. Apply setup.sql and migrations 001 through 004 once in numeric order. Run 003 in a transaction. Migration 004 requires access to auth.sessions and auth.users. It rejects uploads without current consent and gives recently authenticated users the ability to delete their own account. Check ownership dependencies and backup policies before enabling it. Do not share this project with another service.
2. Enable Google only. Use Google's web OAuth client for the Supabase callback. Register the exact return http://127.0.0.1:47853/tilde/ in Supabase. Use the system browser and PKCE. Do not use wildcard redirects.
3. Put the Supabase HTTPS URL and public publishable key in supabase.json. Access control rests on the database policies and session checks.
4. Build and run node test.cjs. For additional checks use playwright-core with Chrome and @electric-sql/pglite. Run node auth-test.cjs before node database-test.cjs. The tests use simulated sign-in and disposable in-memory data.

## Local copies

On Windows the profile lives in %LOCALAPPDATA%/Tilde/Profile. Sign out ends a session. Forget this profile also clears local lessons, settings and downloads for the selected profile. Delete cloud history preserves local copies. Clearing the entire WebView2 profile while the app is closed removes all local profiles, including guest work. Back up wanted records first.

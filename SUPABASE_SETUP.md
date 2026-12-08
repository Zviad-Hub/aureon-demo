# AUREON Supabase setup

This repository uses a separate Supabase project for AUREON accounts. Do not reuse credentials from another project.

## 1. Create the project
1. Create a new project at https://supabase.com/dashboard.
2. Name it `aureon` (or `aureon-production`).
3. Choose a strong database password and keep it private.
4. Wait until the database is ready.

## 2. Create the database tables
1. Open the new project's **SQL Editor**.
2. Open `supabase/schema.sql` in this repository.
3. Copy the complete SQL into the SQL Editor and run it.
4. Confirm that `player_profiles` and `player_game_state` exist under Table Editor.

## 3. Configure the browser client
1. In Supabase, open **Project Settings → API** (or API Keys).
2. Copy the **Project URL** and the **anon / publishable public key**.
3. Put them in `supabase-config.js`.
4. Never use or share the `service_role` / secret key. It must never be exposed in GitHub Pages or browser JavaScript.

## 4. Authentication settings
- In **Authentication → URL Configuration**, add `https://zviad-hub.github.io/aureon-demo/` as the Site URL.
- Add the same URL to Redirect URLs.
- Keep email confirmation enabled for production accounts; configure SMTP before public launch.

## Security notes
- Supabase Auth handles passwords; this project does not store passwords in its own tables.
- Row Level Security isolates profiles and game-state reads by authenticated user.
- Browser clients intentionally have no write permission to `player_game_state`. This prevents a player from directly editing their balance. Authoritative game-state writes must be implemented server-side before persistent balances are enabled.
- Only share the Project URL and anon/publishable public key. Never share database passwords, service-role keys, recovery codes, or user passwords.

## Current status
This is the account/database foundation. The UI login/register wiring and server-authoritative game-state operations are separate implementation steps and must be completed and tested before calling account security finished.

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

## 5. Enable cloud saves
After the base schema has been run, open `supabase/migrations/20261208_player_state_policies.sql`, copy its contents into Supabase SQL Editor, and run it once. This allows a signed-in player to read and save only their own demo game state. The game now loads that state after login and saves progress to Supabase.

## Security notes
- Supabase Auth handles passwords; this project does not store passwords in its own tables.
- Row Level Security isolates profiles and game-state rows by authenticated user.
- Important: AUREON currently uses non-redeemable virtual demo credits only. Because the browser can update its own demo state, a technically skilled player could manipulate the demo balance. Do not use this client-writable balance for real-money play, deposits, withdrawals, prizes, or crypto conversion. Those require a server-authoritative game engine and a separate legal/compliance review.
- Only share the Project URL and anon/publishable public key. Never share database passwords, service-role keys, recovery codes, or user passwords.


## 6. Prepare the server-authoritative demo credit ledger
1. Open `supabase/migrations/20261209_demo_credit_ledger.sql` in this repository.
2. Copy the complete SQL into the AUREON Supabase project's SQL Editor and run it once.
3. Confirm that `demo_credit_accounts` and `demo_credit_ledger` appear in Table Editor.
4. This migration is only the protected ledger foundation. It does not credit any account by itself.
5. The browser must never call `credit_verified_sepolia_demo`. A trusted server-side verifier must first validate the Sepolia transaction and then call this function using the server-only service-role credential.
6. Never paste a service-role key, database password, wallet private key, or seed phrase into GitHub files, browser code, or ChatGPT.

The current browser-only Sepolia checker is a display/verification prototype, not a secure deposit processor. Do not treat its success message as authorization to credit an account. The existing `player_game_state` balance remains a client-writable demo value and must not be used for redeemable value or cash-out.

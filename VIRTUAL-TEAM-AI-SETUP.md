# PBC Virtual Team AI – deployment steps

This update connects four separate, persistent AI workspaces to the existing PBC Supabase project. The agents are advisory/read-only: they can analyse project records and draft recommendations, but cannot approve decisions or change project records.

## 1. Apply the database migration

In Supabase Dashboard → SQL Editor, run `supabase/virtual-team-migration.sql` once. It creates only `virtual_team_messages`; it does not alter `project_records`, imports, assets, payments, Monthly Closed Out, or existing user roles.

## 2. Deploy the Edge Function

From the repository root, with Supabase CLI linked to the existing project:

```bash
supabase functions deploy pbc-virtual-agent
```

Set secrets (never put these in Vite environment variables or GitHub):

```bash
supabase secrets set OPENAI_API_KEY=YOUR_OPENAI_API_KEY
supabase secrets set OPENAI_MODEL=gpt-4.1-mini
```

The Supabase Edge Function runtime already provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Do not expose the service-role key to the browser.

## 3. Verify access

- Sign in using an account whose `user_profiles.role` is `Project Manager` or `Administrator`.
- Open Virtual Team and test each workspace separately.
- Each workspace has its own conversation history per signed-in user.
- Other roles receive HTTP 403 from the function. The AI endpoint cannot update or approve PBC records.

## Important

The source frontend requires the existing Vercel variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The app must be redeployed after merging these source changes. The Supabase migration and Edge Function deployment are separate steps; a GitHub/Vercel deployment alone does not deploy the Edge Function.

-- PBC Virtual Team: private, persistent agent conversations
create table if not exists public.virtual_team_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_key text not null check (agent_key in ('manager','mep','civil','documents')),
  sender text not null check (sender in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists virtual_team_messages_user_agent_created_idx
  on public.virtual_team_messages(user_id, agent_key, created_at);
alter table public.virtual_team_messages enable row level security;
drop policy if exists "Users read own virtual team messages" on public.virtual_team_messages;
create policy "Users read own virtual team messages" on public.virtual_team_messages
  for select to authenticated using (user_id = auth.uid());
-- The Edge Function uses the service role to write assistant responses after validating the JWT and PM role.
revoke all on public.virtual_team_messages from anon;
grant select on public.virtual_team_messages to authenticated;

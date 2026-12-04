-- A webhook may be delivered more than once. Only the server can claim an event.
-- Message contents are not stored in this table.
create table public.instagram_dm_events (
  message_id text primary key,
  instagram_account_id text not null,
  sender_id text not null,
  received_at timestamptz not null,
  status text not null default 'processing'
    check (status in ('processing', 'sent', 'failed', 'unknown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.instagram_dm_events enable row level security;
revoke all on public.instagram_dm_events from public, anon, authenticated;
grant select, insert, update on public.instagram_dm_events to service_role;

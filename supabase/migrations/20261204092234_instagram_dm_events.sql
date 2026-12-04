-- A webhook may be delivered more than once. Only the server can claim an event.
-- Message contents are not stored in this table.
create table public.instagram_dm_events (
  message_id text primary key,
  instagram_account_id text not null,
  sender_id text not null,
  received_at timestamptz not null,
  status text not null default 'processing'
    check (status in ('processing', 'sending', 'sent', 'failed', 'unknown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.instagram_dm_events enable row level security;
revoke all on public.instagram_dm_events from public, anon, authenticated;
grant select, insert, update on public.instagram_dm_events to service_role;
grant select on public.instagram_dm_events to authenticated;
create policy "Admins can inspect Instagram reply status"
  on public.instagram_dm_events for select to authenticated
  using ((select public.is_admin()));

-- Only work that has not begun sending may be recovered automatically.
create function public.claim_instagram_dm_event(
  p_message_id text, p_account_id text, p_sender_id text, p_received_at timestamptz
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  claimed text;
begin
  insert into public.instagram_dm_events (message_id, instagram_account_id, sender_id, received_at)
  values (p_message_id, p_account_id, p_sender_id, p_received_at)
  on conflict (message_id) do update
    set status = 'processing', updated_at = now()
    where public.instagram_dm_events.status = 'failed'
       or (public.instagram_dm_events.status = 'processing'
           and public.instagram_dm_events.updated_at < now() - interval '3 minutes')
  returning message_id into claimed;
  return claimed is not null;
end;
$$;

revoke all on function public.claim_instagram_dm_event(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_instagram_dm_event(text, text, text, timestamptz) to service_role;

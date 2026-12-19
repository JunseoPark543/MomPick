-- A single admin choice covers accepting a post, the opening DM and follow-ups.
-- Keep the existing audit fields. A partial legacy opt-in cannot activate new sends.
alter table public.instagram_collab_control
  add column enabled_at timestamptz,
  add column last_slot_at timestamptz;
update public.instagram_collab_control
   set enabled = false, followup_enabled = false
 where (enabled or followup_enabled) and not (
   enabled and followup_enabled and exists (select 1 from public.instagram_dm_control where id and enabled)
 );
update public.instagram_collab_control set enabled_at = now() where enabled;
alter table public.instagram_collab_control
  add constraint instagram_collab_single_switch check (enabled = followup_enabled);

create trigger set_instagram_collab_enabled_at
  before update of enabled on public.instagram_collab_control
  for each row execute function public.set_instagram_dm_enabled_at();
grant update (last_slot_at) on public.instagram_collab_control to service_role;

-- The 15-minute job only observes invitations. Only a scheduled batch can
-- claim automatic acceptance. Manual confirmation uses its own existing RPC.
create or replace function public.claim_instagram_collab(p_media_id text)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.instagram_collab_control
    where id and enabled and last_slot_at >= enabled_at
      and last_slot_at between now() - interval '2 minutes' and now()
      and exists (select 1 from public.instagram_dm_schedule_slots where scheduled_at = last_slot_at)
      and (retry_after is null or retry_after <= now()) for update;
  if not found then return 'closed'; end if;
  if exists (select 1 from public.instagram_collab_attempts where media_id = p_media_id and status <> 'limited')
    then return 'duplicate'; end if;
  if (select count(*) from public.instagram_collab_attempts where attempted_at >= now() - interval '24 hours') >= 50
    then return 'limited'; end if;
  insert into public.instagram_collab_attempts (media_id) values (p_media_id);
  return 'claimed';
end;
$$;
revoke all on function public.claim_instagram_collab(text) from public, anon, authenticated;
grant execute on function public.claim_instagram_collab(text) to service_role;

create or replace function public.claim_instagram_dm_batch(p_cutoff timestamptz)
returns table(message_id text, sender_id text, instagram_account_id text, received_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare
  chosen record;
  general_on boolean;
  collab_on boolean;
begin
  select enabled and enabled_at <= p_cutoff into general_on from public.instagram_dm_control where id;
  select enabled and enabled_at <= p_cutoff into collab_on from public.instagram_collab_control where id;
  if not (coalesce(general_on, false) or coalesce(collab_on, false)) then return; end if;
  -- Finish the opening DMs before examining any pending messages from the same people.
  if exists (select 1 from public.instagram_collab_control
     where id and last_slot_at = p_cutoff and (last_checked_at is null or last_checked_at < p_cutoff)
       and now() < p_cutoff + interval '3 minutes') then return; end if;

  update public.instagram_dm_events as e set status = 'queued', updated_at = now()
   where e.status = 'processing' and e.updated_at < now() - interval '3 minutes';
  -- A worker may have stopped after sending. Never resend an uncertain delivery.
  update public.instagram_dm_events as e set status = 'unknown', updated_at = now()
   where e.status = 'sending' and e.updated_at < now() - interval '5 minutes';
  update public.instagram_dm_events as e set status = 'expired', updated_at = now()
   where e.status = 'queued' and e.received_at <= now() - interval '24 hours';

  select e.sender_id, e.instagram_account_id into chosen
    from public.instagram_dm_events as e
    where e.status = 'queued' and e.created_at <= p_cutoff
      and e.received_at <= p_cutoff
      -- Returning a disabled conversation to the queue leaves it available for
      -- manual processing, without repeatedly blocking this slot's other senders.
      and ((e.retry_after is null and e.updated_at <= p_cutoff) or e.retry_after <= now())
      -- Only the conversation history can confirm the exact preceding outbound ID.
      and (general_on or (collab_on and exists (
        select 1 from public.instagram_collab_attempts a
         where a.dm_account_id = e.instagram_account_id and a.dm_sender_id = e.sender_id
           and a.last_reply_id is not null
      )))
      and not exists (select 1 from public.instagram_dm_events as busy
        where busy.sender_id = e.sender_id and busy.instagram_account_id = e.instagram_account_id
          and busy.status in ('processing', 'sending'))
    order by e.received_at
    for update of e skip locked limit 1;
  if not found then return; end if;
  if not pg_try_advisory_xact_lock(hashtextextended(chosen.instagram_account_id || ':' || chosen.sender_id, 0)) then return; end if;

  update public.instagram_dm_events as e set status = 'processing', updated_at = now(), retry_after = null
   where e.sender_id = chosen.sender_id and e.instagram_account_id = chosen.instagram_account_id
     and e.status = 'queued' and e.created_at <= p_cutoff and e.received_at <= p_cutoff;

  return query select e.message_id, e.sender_id, e.instagram_account_id, e.received_at
    from public.instagram_dm_events as e
   where e.sender_id = chosen.sender_id and e.instagram_account_id = chosen.instagram_account_id
     and e.status = 'processing' and e.created_at <= p_cutoff and e.received_at <= p_cutoff
   order by e.received_at desc, e.created_at desc, e.message_id desc limit 1;
end;
$$;
revoke all on function public.claim_instagram_dm_batch(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_instagram_dm_batch(timestamptz) to service_role;

-- Only the Edge Function can claim the items confirmed by an administrator.
-- Manual runs do not change any automatic switches or timers.
create function public.claim_instagram_collab_now(p_media_ids text[])
returns text language plpgsql security invoker set search_path = '' as $$
declare
  n integer := cardinality(p_media_ids);
begin
  if n is null or n not between 1 and 50 or
     (select count(distinct id) from unnest(p_media_ids) as t(id) where id ~ '^[0-9]{1,32}$') <> n
  then return 'invalid'; end if;

  -- Serialize with claim_instagram_collab, including its rolling quota.
  perform 1 from public.instagram_collab_control
    where id and (retry_after is null or retry_after <= now()) for update;
  if not found then return 'limited'; end if;
  if exists (select 1 from public.instagram_collab_attempts
              where media_id = any(p_media_ids) and status <> 'limited')
    then return 'duplicate'; end if;
  if (select count(*) from public.instagram_collab_attempts
        where attempted_at >= now() - interval '24 hours') + n > 50
    then return 'limited'; end if;

  insert into public.instagram_collab_attempts(media_id) select unnest(p_media_ids);
  return 'claimed';
end;
$$;
revoke all on function public.claim_instagram_collab_now(text[]) from public, anon, authenticated;
grant execute on function public.claim_instagram_collab_now(text[]) to service_role;

-- Match the newest message that was shown, never a substitute sender. Use
-- the same per-thread lock and processing states as claim_instagram_dm_batch.
create function public.claim_instagram_dm_now(p_account_id text, p_message_id text)
returns table(message_id text, sender_id text, instagram_account_id text, received_at timestamptz, cutoff timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare
  target public.instagram_dm_events%rowtype;
begin
  select e.* into target from public.instagram_dm_events e
    where e.instagram_account_id = p_account_id and e.message_id = p_message_id and e.status = 'queued'
      and e.received_at > now() - interval '24 hours' and e.received_at <= now()
      and (e.retry_after is null or e.retry_after <= now())
    for update skip locked;
  if not found then return; end if;
  if not pg_try_advisory_xact_lock(hashtextextended(p_account_id || ':' || target.sender_id, 0))
    then return; end if;
  if exists (select 1 from public.instagram_dm_events e
    where e.instagram_account_id = p_account_id and e.sender_id = target.sender_id and
      (e.status in ('processing','sending') or (e.status = 'queued' and
        (e.received_at, e.created_at, e.message_id) > (target.received_at, target.created_at, target.message_id))))
    then return; end if;

  update public.instagram_dm_events e set status = 'processing', updated_at = now(), retry_after = null
    where e.instagram_account_id = p_account_id and e.sender_id = target.sender_id
      and e.status = 'queued' and e.received_at > now() - interval '24 hours'
      and e.created_at <= now() and e.received_at <= now();
  return query select target.message_id, target.sender_id, target.instagram_account_id, target.received_at, now();
end;
$$;
revoke all on function public.claim_instagram_dm_now(text,text) from public, anon, authenticated;
grant execute on function public.claim_instagram_dm_now(text,text) to service_role;

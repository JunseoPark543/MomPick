-- The new opt-in is separate from accepting public posts and from the global DM switch.
-- Both existing tables already have administrator-only RLS. No message or caption is stored.
alter table public.instagram_collab_control
  add column followup_enabled boolean not null default false;
grant update (followup_enabled) on public.instagram_collab_control to authenticated;

drop trigger log_instagram_collab_switch on public.instagram_collab_control;
create trigger log_instagram_collab_switch
  after update of enabled, followup_enabled on public.instagram_collab_control
  for each row when (old.enabled is distinct from new.enabled
                  or old.followup_enabled is distinct from new.followup_enabled)
  execute function public.log_admin_change();

-- A confirmed outbound ID links the next reply to this conversation. Manual replies break the chain.
-- Data expires with the existing 14-day cleanup of instagram_collab_attempts.
alter table public.instagram_collab_attempts
  add column dm_status text check (dm_status in ('sent','skipped','failed','unknown')),
  add column dm_account_id text,
  add column dm_sender_id text,
  add column last_reply_id text,
  add constraint instagram_collab_delivery_check check (
    (dm_status is null or status = 'accepted') and
    case when dm_status = 'sent' then
      dm_account_id is not null and dm_sender_id is not null and last_reply_id is not null
    else
      dm_account_id is null and dm_sender_id is null and last_reply_id is null
    end
  );
grant update (dm_status, dm_account_id, dm_sender_id, last_reply_id)
  on public.instagram_collab_attempts to service_role;
create unique index instagram_collab_last_reply_idx
  on public.instagram_collab_attempts (dm_account_id, dm_sender_id, last_reply_id)
  where last_reply_id is not null;

alter table public.instagram_dm_events drop constraint instagram_dm_events_status_check;
alter table public.instagram_dm_events add constraint instagram_dm_events_status_check
  check (status in ('queued','processing','sending','sent','reacted','failed','unknown','cancelled','expired'));

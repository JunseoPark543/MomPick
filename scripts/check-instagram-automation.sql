-- 격리 DB에서만 실행한다. 예약 발송 대상이 설정된 환경에서는 진행하지 않는다.
begin;
do $$
begin
  if exists (select 1 from public.instagram_dm_scheduler_secret where project_ref is not null) then
    raise exception 'Use an unbound test database';
  end if;
  if exists (select 1 from public.instagram_collab_control where enabled or followup_enabled)
     or exists (select 1 from public.instagram_dm_control where enabled) then
    raise exception 'Automation must be off in the test database';
  end if;
  if (select count(*) from cron.job where active and jobname in ('instagram-dm-scheduler','instagram-collab-scheduler')) <> 2 then
    raise exception 'Missing scheduled tasks';
  end if;
  if has_table_privilege('anon','public.instagram_collab_control','select')
    or has_table_privilege('authenticated','public.instagram_dm_scheduler_secret','select')
    or has_column_privilege('authenticated','public.instagram_collab_control','last_result','update')
    or has_column_privilege('authenticated','public.instagram_collab_control','enabled_at','update')
    or has_column_privilege('authenticated','public.instagram_collab_control','last_slot_at','update')
    or has_column_privilege('service_role','public.instagram_collab_control','followup_enabled','update')
    or has_column_privilege('authenticated','public.instagram_collab_attempts','last_reply_id','update')
    or has_column_privilege('anon','public.instagram_collab_attempts','dm_sender_id','select')
    or has_column_privilege('service_role','public.instagram_collab_control','enabled','update')
    or has_function_privilege('authenticated','public.claim_instagram_collab(text)','execute')
    or has_function_privilege('anon','public.claim_instagram_collab(text)','execute')
    or has_function_privilege('anon','public.claim_instagram_collab_now(text[])','execute')
    or has_function_privilege('authenticated','public.claim_instagram_collab_now(text[])','execute')
    or has_function_privilege('anon','public.claim_instagram_dm_now(text,text)','execute')
    or has_function_privilege('authenticated','public.claim_instagram_dm_now(text,text)','execute')
    or has_function_privilege('authenticated','private.dispatch_instagram_job(text)','execute') then
    raise exception 'Unexpected privileges';
  end if;
end $$;

insert into auth.users(id, raw_user_meta_data)
values ('d38ad8a3-cd86-4989-8ea3-840cc84e55bb', '{"adult_confirmed":true,"terms_agreed":true}');
insert into public.admin_users(user_id) values ('d38ad8a3-cd86-4989-8ea3-840cc84e55bb');

set local role authenticated;
-- 관리자 업무는 2단계 로그인(aal2) 세션만 할 수 있다 (20261222050300).
set local request.jwt.claims = '{"aal":"aal2"}';
set local request.jwt.claim.sub = '3c196108-03fd-46c3-bc11-df6bbd46b1bc';
do $$
begin
  update public.instagram_collab_control set enabled = true, followup_enabled = true where id;
  if found or exists (select 1 from public.instagram_collab_control) then
    raise exception 'Non-admin has access';
  end if;
end $$;

set local role service_role;
do $$ begin
  if public.claim_instagram_collab('101') <> 'closed' then raise exception 'OFF failed'; end if;
end $$;

savepoint manual_checks;
insert into public.instagram_dm_events(message_id, sender_id, instagram_account_id, received_at, status)
values ('old','alice','a',now()-interval '5 minutes','queued'),
       ('latest','alice','a',now()-interval '1 minute','queued'),
       ('other','bob','a',now()-interval '2 minutes','queued'),
       ('late','eve','a',now()-interval '24 hours','queued'),
       ('unknown','dave','a',now()-interval '8 minutes','unknown');
do $$
declare mid text;
begin
  if public.claim_instagram_collab_now(array['9001','9002']) <> 'claimed' then raise exception 'Manual claim failed'; end if;
  if public.claim_instagram_collab_now(array['9002','9003']) <> 'duplicate'
     or exists(select 1 from public.instagram_collab_attempts where media_id = '9003')
    then raise exception 'Manual group not atomic'; end if;
  foreach mid in array array['unknown','late','old','missing'] loop
    if exists(select 1 from public.claim_instagram_dm_now('a',mid)) then raise exception 'Ineligible DM'; end if;
  end loop;
  if not exists(select 1 from public.claim_instagram_dm_now('a','latest') where sender_id='alice') then raise exception 'DM not claimed'; end if;
  if exists(select 1 from public.claim_instagram_dm_now('a','latest')) then raise exception 'DM claimed twice'; end if;
  if (select count(*) from public.instagram_dm_events where sender_id='alice' and status='processing') <> 2
    or not exists(select 1 from public.instagram_dm_events where message_id='other' and status='queued')
    then raise exception 'Wrong thread'; end if;
  if exists(select 1 from public.instagram_dm_control where enabled)
     or exists(select 1 from public.instagram_collab_control where enabled or followup_enabled)
    then raise exception 'Manual run enabled automation'; end if;
  update public.instagram_collab_control set retry_after = now() + interval '1 hour' where id;
  if public.claim_instagram_collab_now(array['9003']) <> 'limited' then raise exception 'Manual backoff failed'; end if;
end $$;
rollback to savepoint manual_checks;

set local role authenticated;
set local request.jwt.claim.sub = 'd38ad8a3-cd86-4989-8ea3-840cc84e55bb';
do $$ begin
  begin
    update public.instagram_collab_control set enabled = true where id;
    raise exception 'Acceptance cannot be enabled alone';
  exception when check_violation then null; end;
end $$;
update public.instagram_collab_control set enabled = true, followup_enabled = true where id and not enabled;
do $$ begin
  if not exists(select 1 from public.instagram_collab_control where enabled and followup_enabled and enabled_at = now())
    then raise exception 'Admin opt-in unavailable'; end if;
end $$;

set local role service_role;
do $$
begin
  if public.claim_instagram_collab('101') <> 'closed' then raise exception 'Off-schedule acceptance'; end if;
  update public.instagram_collab_control set last_slot_at = now() where id;
  if public.claim_instagram_collab('101') <> 'closed' then raise exception 'No slot was scheduled'; end if;
  insert into public.instagram_dm_schedule_slots(day,slot,scheduled_at) values ('2100-01-01',0,now());
  update public.instagram_collab_control set last_slot_at = now() where id and last_slot_at < now();
  if found then raise exception 'Same slot processed twice'; end if;
  if public.claim_instagram_collab('101') <> 'claimed' then raise exception 'Claim failed'; end if;
  update public.instagram_collab_attempts set status = 'unknown' where media_id = '101';
  if public.claim_instagram_collab('101') <> 'duplicate' then raise exception 'Uncertain action retried'; end if;
  if public.claim_instagram_collab('102') <> 'claimed' then raise exception 'Second claim failed'; end if;
  update public.instagram_collab_attempts set status = 'limited' where media_id = '102';
  update public.instagram_collab_control set retry_after = now() + interval '1 hour' where id;
  if public.claim_instagram_collab('102') <> 'closed' then raise exception 'Backoff failed'; end if;
  update public.instagram_collab_control set retry_after = null where id;
  if public.claim_instagram_collab('102') <> 'claimed' then raise exception 'Eligible retry failed'; end if;
  insert into public.instagram_collab_attempts(media_id,status)
    select n::text,'accepted' from generate_series(200,246) as n;
  update public.instagram_collab_attempts set dm_status='unknown'
    where media_id='200' and status='accepted' and dm_status is null;
  update public.instagram_collab_attempts set dm_status='unknown'
    where media_id='200' and status='accepted' and dm_status is null;
  if found then raise exception 'Thank-you claimed twice'; end if;
  update public.instagram_collab_attempts set dm_status='sent',dm_account_id='123',dm_sender_id='456',last_reply_id='thanks'
    where media_id='200' and dm_status='unknown';
  if not found then raise exception 'Delivery not linked'; end if;
  begin
    update public.instagram_collab_attempts set dm_status='sent',dm_account_id='123',dm_sender_id='456',last_reply_id='thanks'
      where media_id='201';
    raise exception 'Duplicate linked message';
  exception when unique_violation then null;
  end;
  if public.claim_instagram_collab('103') <> 'limited' then raise exception '24h limit failed'; end if;
  if public.claim_instagram_collab_now(array['103']) <> 'limited' then raise exception 'Manual 24h limit failed'; end if;
end $$;

insert into public.instagram_dm_events(message_id, instagram_account_id, sender_id, received_at, status, updated_at)
values ('older','123','456',now() - interval '4 minutes','queued',now()),
       ('general','123','general',now() - interval '5 minutes','queued',now()),
       ('newer','123','456',now() - interval '2 minutes','queued',now()),
       ('expired','123','789',now() - interval '25 hours','queued',now()),
       ('interrupted','123','789',now() - interval '7 minutes','sending',now() - interval '6 minutes');
do $$
begin
  if exists(select * from public.claim_instagram_dm_batch(now())) then raise exception 'Overlapping acceptance and replies'; end if;
  update public.instagram_collab_control set last_checked_at = now() where id;
  if (select message_id from public.claim_instagram_dm_batch(now())) is distinct from 'newer'
    then raise exception 'Wrong DM in batch'; end if;
  if (select count(*) from public.instagram_dm_events where status='processing') <> 2
    or not exists(select 1 from public.instagram_dm_events where message_id='expired' and status='expired')
    or not exists(select 1 from public.instagram_dm_events where message_id='interrupted' and status='unknown')
    then raise exception 'Incorrect DM grouping or status'; end if;
  update public.instagram_dm_events set status='reacted' where status='processing';
  if exists(select * from public.claim_instagram_dm_batch(now())) then raise exception 'Reaction repeated or general DM claimed'; end if;
  if not exists(select 1 from public.instagram_dm_events where message_id='general' and status='queued')
    then raise exception 'General message lost while disabled'; end if;
end $$;

set local role authenticated;
do $$
begin
  if (select count(*) from public.instagram_collab_attempts) <> 50 then raise exception 'Admin audit unavailable'; end if;
  if not exists (select 1 from public.admin_actions where target_table = 'instagram_collab_control'
     and detail -> 'new' ->> 'followup_enabled' = 'true')
    then raise exception 'Admin action not recorded'; end if;
end $$;
update public.instagram_collab_control set enabled = false, followup_enabled = false where id;
update public.instagram_dm_control set enabled = true where id;
set local role service_role;
do $$ begin
  if public.claim_instagram_collab('104') <> 'closed' then raise exception 'Disable failed'; end if;
  if exists(select * from public.claim_instagram_dm_batch(now() - interval '1 second'))
    then raise exception 'Processed a past batch'; end if;
  if (select message_id from public.claim_instagram_dm_batch(now())) is distinct from 'general'
    then raise exception 'General DM switch failed'; end if;
end $$;
rollback;

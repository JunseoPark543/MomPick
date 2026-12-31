-- 대화 참여자가 아닌 관리자는 신고한 시점까지의 문맥만 요청할 수 있다.
alter table public.reports drop constraint reports_reason_check,
  add constraint reports_reason_check check (reason in ('spam','abuse','privacy','misinfo','other','fraud'));
drop policy "관리자는 신고된 채팅방 보기" on public.chat_rooms;
drop policy "관리자는 신고된 채팅 보기" on public.chat_messages;

create table private.trade_holds (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  report_id uuid references public.reports(id) on delete set null,
  expires_at timestamptz not null,
  note text not null check (char_length(note) between 2 and 200)
);
alter table private.trade_holds enable row level security;
revoke all on private.trade_holds from public, anon, authenticated;

create function private.check_trade_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
declare seller uuid; buyer uuid;
begin
  if tg_table_name='chat_messages' then
    select seller_id,buyer_id into seller,buyer from public.chat_rooms where id=new.room_id;
  elsif tg_table_name='chat_rooms' then
    select seller_id into seller from public.used_items where id=new.item_id;
    buyer := new.buyer_id;
  else
    seller := new.seller_id;
    buyer := new.buyer_id;
  end if;
  if exists (select from private.trade_holds where member_id in (seller,buyer) and expires_at>now()) then
    raise exception using errcode='P0022', message='이 거래는 일시적으로 이용할 수 없어요.';
  end if;
  return new;
end;
$$;
revoke all on function private.check_trade_hold() from public,anon,authenticated;
create trigger trade_hold_listing before insert or update of status on public.used_items
  for each row execute function private.check_trade_hold();
create trigger trade_hold_contact before insert on public.chat_rooms
  for each row execute function private.check_trade_hold();
create trigger trade_hold_message before insert on public.chat_messages
  for each row execute function private.check_trade_hold();

create function private.trade_subject(r public.reports) returns uuid
language sql stable set search_path='' as $$
  select coalesce(
    (select seller_id from public.used_items where id=r.used_item_id),
    (select case when seller_id=r.reporter_id then buyer_id else seller_id end
       from public.chat_rooms where id=r.chat_room_id and r.reporter_id in (buyer_id,seller_id))
  )
$$;
revoke all on function private.trade_subject(public.reports) from public,anon,authenticated;

create function public.trade_report_context(p_report_id uuid)
returns table (nickname text, reporter_count bigint, held_until timestamptz, excerpts jsonb)
language plpgsql security definer set search_path='' as $$
declare r public.reports; subject uuid;
begin
  if not public.is_admin() then raise exception '관리자만 열람할 수 있어요.'; end if;
  select * into strict r from public.reports where id=p_report_id;
  subject := private.trade_subject(r);
  if subject is null then raise exception '신고된 거래를 찾을 수 없어요.'; end if;
  insert into public.admin_actions(admin_id,action,target_table,target_id)
    values (auth.uid(),'REVIEW','reports',r.id::text);
  return query select p.nickname,
    (select count(distinct x.reporter_id) from public.reports x
      where x.status<>'dismissed' and x.created_at>=now()-interval '30 days' and private.trade_subject(x)=subject),
    (select expires_at from private.trade_holds where member_id=subject and expires_at>now()),
    coalesce((select jsonb_agg(jsonb_build_object('other',m.sender_id=subject,'text',m.body) order by m.id)
      from (select id,sender_id,body from public.chat_messages
        where room_id=r.chat_room_id and created_at<=r.created_at and r.status='pending'
        order by id desc limit 20) m),'[]'::jsonb)
  from public.profiles p where p.id=subject;
end;
$$;

create function public.manage_trade_hold(p_report_id uuid, p_note text, p_days int)
returns void language plpgsql security definer set search_path='' as $$
declare r public.reports; subject uuid;
begin
  if not public.is_admin() then raise exception '관리자 권한이 필요해요.'; end if;
  select * into strict r from public.reports where id=p_report_id for update;
  subject:=private.trade_subject(r);
  if subject is null or subject=auth.uid() or p_days is null or p_days not in (0,1,3,7)
     or coalesce(length(trim(p_note)),0) not between 2 and 200 then
    raise exception '대상과 제한 기간, 사유를 다시 확인해 주세요.';
  end if;
  if p_days=0 then
    delete from private.trade_holds where member_id=subject;
  else
    if r.status='dismissed' then raise exception '기각한 신고로 제한할 수 없어요.'; end if;
    insert into private.trade_holds(member_id,report_id,expires_at,note)
    values(subject,r.id,now()+make_interval(days=>p_days),trim(p_note))
    on conflict(member_id) do update set report_id=excluded.report_id,expires_at=excluded.expires_at,note=excluded.note;
    update public.reports set status='reviewed' where id=r.id;
  end if;
  insert into public.admin_actions(admin_id,action,target_table,target_id,detail)
  values (auth.uid(),case when p_days=0 then 'RELEASE' else 'HOLD' end,'trade_holds',subject::text,
    jsonb_build_object('report',r.id,'days',p_days,'reason',trim(p_note)));
end;
$$;
revoke all on function public.trade_report_context(uuid),public.manage_trade_hold(uuid,text,int) from public,anon;
grant execute on function public.trade_report_context(uuid),public.manage_trade_hold(uuid,text,int) to authenticated;

-- 원 신고가 삭제되거나 처리 목록에서 밀려도 진행 중인 제한은 해제할 수 있다.
create index trade_holds_expires on private.trade_holds(expires_at);
create function public.active_trade_holds()
returns table (member_id uuid, nickname text, expires_at timestamptz, note text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception '관리자만 열람할 수 있어요.'; end if;
  return query select h.member_id,p.nickname,h.expires_at,h.note from private.trade_holds h
    join public.profiles p on h.member_id=p.id where h.expires_at>now() order by h.expires_at;
end;
$$;
create function public.release_trade_hold(p_member uuid, p_until timestamptz, p_note text)
returns void language plpgsql security definer set search_path='' as $$
declare original uuid;
begin
  if not public.is_admin() or p_member=auth.uid() then raise exception '관리자 권한이 필요해요.'; end if;
  if coalesce(length(trim(p_note)),0) not between 2 and 200 then
    raise exception '해제 사유를 확인해 주세요.';
  end if;
  delete from private.trade_holds where member_id=p_member and expires_at=p_until and expires_at>now()
    returning report_id into original;
  if not found then raise exception '제한이 변경되었어요. 새로고침 후 다시 확인해 주세요.'; end if;
  insert into public.admin_actions(admin_id,action,target_table,target_id,detail)
    values (auth.uid(),'RELEASE','trade_holds',p_member::text,
      jsonb_build_object('report',original,'days',0,'reason',trim(p_note)));
end;
$$;
revoke all on function public.active_trade_holds(),public.release_trade_hold(uuid,timestamptz,text) from public,anon;
grant execute on function public.active_trade_holds(),public.release_trade_hold(uuid,timestamptz,text) to authenticated;

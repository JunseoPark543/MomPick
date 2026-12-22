-- 개인별 방문 경로는 보관하지 않고 제휴 QR은 일자별 숫자만 합산한다.
create table private.partner_guides (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 60),
  district text not null,
  notice text not null check(length(btrim(notice)) between 2 and 500),
  offer text not null default '' check(length(offer)<=100),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table private.partner_daily (
  partner_id uuid references private.partner_guides on delete cascade,
  day date default (now() at time zone 'Asia/Seoul')::date,
  views bigint not null default 0,
  joins bigint not null default 0,
  uses bigint not null default 0,
  primary key(partner_id, day)
);
create table private.activity_weeks (
  member_id uuid primary key references public.profiles on delete cascade,
  latest date not null, previous date, attributed boolean not null default false
);
create table private.offer_uses (
  member_id uuid references public.profiles on delete cascade,
  partner_id uuid references private.partner_guides on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (member_id,partner_id)
);
alter table private.partner_guides enable row level security;
alter table private.partner_daily enable row level security;
alter table private.activity_weeks enable row level security;
alter table private.offer_uses enable row level security;
revoke all on private.partner_guides,private.partner_daily,private.activity_weeks,private.offer_uses from public,anon,authenticated;

-- 기관을 발급하거나 보류한다. 새 QR별로 혜택 조건을 고정한다.
create function public.manage_partner_guide(p_name text, p_district text, p_notice text, p_offer text,
    p_id uuid default null, p_active boolean default true)
returns uuid language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
  if not public.is_admin() then raise exception '관리자 권한이 필요해요.'; end if;
  if p_id is null then
    if not exists(select from public.neighborhoods where sigungu=p_district) then
      raise exception '서비스 대상 지역을 골라 주세요.';
    end if;
    insert into private.partner_guides(name,district,notice,offer,active)
      values(trim(p_name),p_district,trim(p_notice),trim(p_offer),p_active) returning id into item;
  else
    update private.partner_guides set active=p_active where id=p_id returning id into strict item;
  end if;
  insert into public.admin_actions(admin_id,action,target_table,target_id,detail)
    values(auth.uid(),case when p_id is null then 'INSERT' else 'UPDATE' end,'partner_guides',
      item::text,jsonb_build_object('active',p_active));
  return item;
end;
$$;

-- 누구나 활성화한 안내만 읽는다. 방문은 페이지 표시 수(고유 인원과 다름)다.
create function public.open_partner_guide(p_id uuid)
returns table(name text,district text,notice text,offer text,used_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from private.partner_guides g where g.id=p_id and g.active) then return; end if;
  insert into private.partner_daily as d(partner_id,views) values(p_id,1)
    on conflict(partner_id,day) do update set views=d.views+1;
  return query select g.name,g.district,g.notice,g.offer,u.redeemed_at from private.partner_guides g
    left join private.offer_uses u on u.partner_id=g.id and u.member_id=auth.uid()
    where g.id=p_id and g.active;
end;
$$;

-- 최근 두 활동 주만 기록한다. 가입 후 24시간 이내 최초 유입 한 건만 합산한다.
create function public.record_member_week(p_partner uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); wk date:=date_trunc('week',now() at time zone 'Asia/Seoul')::date;
begin
  if uid is null then raise exception '로그인이 필요해요.'; end if;
  insert into private.activity_weeks as a(member_id,latest) values(uid,wk)
    on conflict(member_id) do update set previous=a.latest,latest=excluded.latest where a.latest<excluded.latest;
  if p_partner is not null and exists(select from private.partner_guides where id=p_partner and active)
      and exists(select from public.profiles where id=uid and created_at>=now()-interval '24 hours') then
    update private.activity_weeks set attributed=true where member_id=uid and not attributed;
    if found then
      insert into private.partner_daily as d(partner_id,joins) values(p_partner,1)
        on conflict(partner_id,day) do update set joins=d.joins+1;
    end if;
  end if;
end;
$$;

create function public.use_partner_offer(p_id uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare result timestamptz;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요.'; end if;
  if not exists (select from public.profiles where id=auth.uid() and neighborhood_code is not null
      and nullif(btrim(nickname),'') is not null) then
    raise exception '닉네임과 동네를 설정해 주세요.';
  end if;
  perform from private.partner_guides where id=p_id and active and offer<>'' for share;
  if not found then raise exception '현재 사용할 수 없는 혜택이에요.'; end if;
  insert into private.offer_uses(member_id,partner_id) values(auth.uid(),p_id)
    on conflict do nothing returning redeemed_at into result;
  if found then
    insert into private.partner_daily as d(partner_id,uses) values(p_id,1)
      on conflict(partner_id,day) do update set uses=d.uses+1;
  else
    select redeemed_at into result from private.offer_uses where member_id=auth.uid() and partner_id=p_id;
  end if;
  return result;
end;
$$;

create function public.partner_dashboard() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare wk date:=date_trunc('week',now() at time zone 'Asia/Seoul')::date;
begin
  if not public.is_admin() then raise exception '관리자 권한이 필요해요.'; end if;
  return jsonb_build_object(
    'week',wk,
    'prior',(select count(*) from private.activity_weeks where latest=wk-7 or previous=wk-7),
    'returned',(select count(*) from private.activity_weeks where latest=wk and previous=wk-7),
    'regions',coalesce((select jsonb_agg(x order by x.sales desc) from (
      select n.sigungu as district,count(*) sales from public.used_items u
      join public.neighborhoods n on n.code=u.neighborhood_code
      where u.status='sold' and u.trade_method='direct' and u.sold_at >= (wk::timestamp at time zone 'Asia/Seoul')
      group by n.sigungu) x),'[]'::jsonb),
    'guides',coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select g.id,g.name,g.district,g.notice,g.offer,g.active,g.created_at,
        coalesce(sum(d.views),0) as views, coalesce(sum(d.joins),0) as joins,coalesce(sum(d.uses),0) as uses
      from private.partner_guides g left join private.partner_daily d on g.id=d.partner_id group by g.id
    ) x),'[]'::jsonb));
end;
$$;
revoke all on function public.manage_partner_guide(text,text,text,text,uuid,boolean),
  public.open_partner_guide(uuid),public.record_member_week(uuid),public.use_partner_offer(uuid),public.partner_dashboard()
  from public,anon,authenticated;
grant execute on function public.manage_partner_guide(text,text,text,text,uuid,boolean),
  public.open_partner_guide(uuid),public.record_member_week(uuid),public.use_partner_offer(uuid),public.partner_dashboard()
  to authenticated;
grant execute on function public.open_partner_guide(uuid) to anon;

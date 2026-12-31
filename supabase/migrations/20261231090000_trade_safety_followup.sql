-- 2026-12-27 운영 배포에서 빠진 12-22 변경을 다시 담는다.
-- 20261222050100·050200 은 운영에 적용한 버전으로 유지하고, 그때 빠진 제품 확인·리콜 신고·비공개 메뉴 차단만 여기에 둔다.
-- 개발 DB 에는 이전 개발본으로 이미 들어가 있으므로 다시 실행해도 같은 결과가 되게 쓴다.

-- 카시트·수유용품은 사용 기간과 리콜 여부(카시트는 사고 이력까지)를 확인해야 등록한다.
alter table public.used_items
  add column if not exists recall_reviewed boolean not null default false,
  add column if not exists accident_free boolean not null default false;
grant insert(recall_reviewed, accident_free), update(recall_reviewed, accident_free) on public.used_items to authenticated;

create or replace function private.guard_listing_safety() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.category in ('carseat','feeding') and (not new.recall_reviewed or
     nullif(btrim(new.usage_period),'') is null or (new.category='carseat' and not new.accident_free)) then
    raise exception '사용 기간과 리콜 여부, 카시트 사고 이력을 먼저 확인해 주세요.';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_listing_safety() from public,anon,authenticated;
drop trigger if exists used_listing_safety on public.used_items;
create trigger used_listing_safety before insert or update of category,usage_period,recall_reviewed,accident_free
on public.used_items for each row execute function private.guard_listing_safety();

-- 리콜 대상 제품을 신고 사유로 받는다.
alter table public.reports drop constraint reports_reason_check,
  add constraint reports_reason_check check (reason in ('spam','abuse','privacy','misinfo','other','fraud','recall'));

-- 비공개 메뉴의 새 접수만 중단한다. 기존 기록은 지우지 않는다.
revoke execute on function public.place_order(jsonb,uuid,text,text,text,text,text),
  public.subscribe_product(uuid,integer,integer,text,text,text,text),
  public.request_sterilization(text[],date,text,text,text,text,text,uuid)
  from public,anon,authenticated;

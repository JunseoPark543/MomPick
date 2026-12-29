-- 키즈카페 입점: 업체가 판매자 웹에서 신청서를 쓰고, 운영팀이 확인한 뒤 부모에게 공개한다.
-- 공개 정보(kids_cafes), 운영팀만 보는 정보(kids_cafe_private), 제출 서류(kids_cafe_documents)를 나눈다.
-- 맘픽은 소개만 한다. 예약·결제·환불은 업체 링크와 전화로 연결한다. 수수료·광고비 칸은 두지 않는다.
--
-- 흐름: 작성 중(draft) → 신청(submitted, 업체 심사 중) → 입점 확정(업체 활동) → 서류 제출·업체 확인
--       → 공개(published). 운영팀은 언제든 숨김(hidden)으로 바꿀 수 있다.
-- 안전검사·보험이 만료되면 상태를 바꾸지 않아도 부모 화면에서 자동으로 빠진다.

-- ─────────────────────────────────────────────
-- 1. 업체 종류: 상품 판매 업체와 키즈카페를 나눈다 (키즈카페 업체는 상품을 올리지 못한다)
-- ─────────────────────────────────────────────
alter table public.sellers
  add column kind text not null default 'goods' check (kind in ('goods', 'kids_cafe'));

drop policy "활동 업체 담당자·관리자가 상품 등록" on public.products;
create policy "활동 업체 담당자·관리자가 상품 등록" on public.products for insert to authenticated
  with check (
    ((select public.is_active_seller_member(seller_id))
      and exists (select 1 from public.sellers s where s.id = seller_id and s.kind = 'goods'))
    or (select public.is_admin())
  );

create or replace function public.can_manage_product_folder(folder text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.is_admin() then return true; end if;
  return public.is_active_seller_member(folder::uuid)
    and exists (select 1 from public.sellers where id = folder::uuid and kind = 'goods');
exception
  when invalid_text_representation then return false;
end;
$$;

-- ─────────────────────────────────────────────
-- 2. 키즈카페 공개 정보
-- ─────────────────────────────────────────────
create table public.kids_cafes (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 30),                -- 상호
  branch_name text not null default '' check (char_length(branch_name) <= 20),  -- 지점명
  summary text not null default '' check (char_length(summary) <= 60),          -- 한 줄 소개
  description text not null default '' check (char_length(description) <= 1500),
  neighborhood_code text references public.neighborhoods (code),               -- 지역 필터(구)·동네 표시
  address text not null default '' check (char_length(address) <= 200),
  latitude double precision check (latitude between 33 and 39),                -- 지도·가까운 순 (운영팀 입력)
  longitude double precision check (longitude between 124 and 132),
  phone text not null default '' check (phone ~ '^[0-9-]{0,20}$'),
  booking_url text not null default ''
    check (booking_url = '' or (booking_url ~* '^https?://\S+$' and char_length(booking_url) <= 500)),
  photos text[] not null default '{}' check (cardinality(photos) <= 8),         -- kids-cafe-photos 저장소 경로, 첫 장이 대표
  -- {"mon": {"open": "10:00", "close": "20:00"} 또는 null(휴무), ... "sun", "last_entry": "...", "closed_note": "..."}
  opening_hours jsonb not null default '{}' check (jsonb_typeof(opening_hours) = 'object'),
  -- {"child": 15000, "guardian": 5000 또는 null, "extra": "추가 요금 안내", "note": "기타"}
  prices jsonb not null default '{}' check (jsonb_typeof(prices) = 'object'),
  base_minutes integer check (base_minutes between 10 and 720),                -- 기본 이용 시간(분)
  min_months integer check (min_months between 0 and 168),                     -- 이용 월령
  max_months integer check (max_months between 0 and 168),
  height_rule text not null default '' check (char_length(height_rule) <= 200),
  guardian_rule text not null default '' check (char_length(guardian_rule) <= 300),
  supplies text not null default '' check (char_length(supplies) <= 300),       -- 준비물
  has_infant_zone boolean not null default false,
  has_nursing_room boolean not null default false,
  has_diaper_table boolean not null default false,
  has_stroller_storage boolean not null default false,
  parking_type text check (parking_type in ('none', 'free', 'paid')),
  parking_note text not null default '' check (char_length(parking_note) <= 200),
  play_facilities text[] not null default '{}'
    check (cardinality(play_facilities) <= 12 and char_length(array_to_string(play_facilities, '')) <= 240),
  food_info text not null default '' check (char_length(food_info) <= 500),
  party_info text not null default '' check (char_length(party_info) <= 500),
  -- {"content": "...", "starts_on": "2027-01-01", "ends_on": "2027-03-31", "how_to_use": "...", "exclusions": "..."}
  benefit jsonb check (benefit is null or jsonb_typeof(benefit) = 'object'),
  refund_info text not null default '' check (char_length(refund_info) <= 1000),
  refund_url text not null default ''
    check (refund_url = '' or (refund_url ~* '^https?://\S+$' and char_length(refund_url) <= 500)),
  owner_name text not null default '' check (char_length(owner_name) <= 30),       -- 사업자 정보(공개 표시)
  business_number text not null default '' check (business_number ~ '^([0-9]{3}-[0-9]{2}-[0-9]{5})?$'),
  -- 아래는 운영팀만 바꾼다 (guard 트리거). 확인 완료·해당 없음·확인 중
  inspection_status text not null default 'pending' check (inspection_status in ('pending', 'verified', 'not_applicable')),
  inspection_expires_at date,
  insurance_status text not null default 'pending' check (insurance_status in ('pending', 'verified')),
  insurance_expires_at date,
  verified_at date,                                                              -- 정보 확인 날짜
  notice text not null default '' check (char_length(notice) <= 200),            -- 임시 휴무 등 상단 안내
  owner_confirmed_at timestamptz,                                                -- 업체가 완성된 페이지를 확인한 시각
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published', 'hidden')),
  submitted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (min_months is null or max_months is null or min_months <= max_months),
  check (inspection_status <> 'verified' or inspection_expires_at is not null),
  check (insurance_status <> 'verified' or insurance_expires_at is not null)
);

create index kids_cafes_seller_idx on public.kids_cafes (seller_id);
create index kids_cafes_status_idx on public.kids_cafes (status);
create index kids_cafes_neighborhood_idx on public.kids_cafes (neighborhood_code);

-- 부모에게 보이는 조건: 공개 + 안전검사(해당 없음 또는 유효) + 보험 유효 + 활동 중인 업체
create function public.kids_cafe_is_open(
  p_status text,
  p_inspection text,
  p_inspection_until date,
  p_insurance text,
  p_insurance_until date,
  p_seller uuid
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status = 'published'
    and (p_inspection = 'not_applicable'
      or (p_inspection = 'verified' and p_inspection_until >= (now() at time zone 'Asia/Seoul')::date))
    and p_insurance = 'verified' and p_insurance_until >= (now() at time zone 'Asia/Seoul')::date
    and exists (select 1 from public.sellers s where s.id = p_seller and s.status = 'active');
$$;

-- 이 키즈카페 업체의 담당자인지
create function public.is_kids_cafe_member(p_cafe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.kids_cafes c join public.seller_members m on m.seller_id = c.seller_id
    where c.id = p_cafe and m.user_id = auth.uid()
  );
$$;

revoke execute on function public.kids_cafe_is_open(text, text, date, text, date, uuid) from public;
revoke execute on function public.is_kids_cafe_member(uuid) from public, anon;
grant execute on function public.kids_cafe_is_open(text, text, date, text, date, uuid) to anon, authenticated;
grant execute on function public.is_kids_cafe_member(uuid) to authenticated;

alter table public.kids_cafes enable row level security;

-- 부모(비회원 포함)는 공개 조건을 만족하는 곳만, 업체 담당자는 자기 신청서를, 관리자는 전부
create policy "비회원은 공개 키즈카페 보기" on public.kids_cafes for select to anon
  using (public.kids_cafe_is_open(status, inspection_status, inspection_expires_at, insurance_status, insurance_expires_at, seller_id));
create policy "회원은 공개 키즈카페와 자기 신청서 보기" on public.kids_cafes for select to authenticated
  using (
    public.kids_cafe_is_open(status, inspection_status, inspection_expires_at, insurance_status, insurance_expires_at, seller_id)
    or (select public.is_seller_member(seller_id))
    or (select public.is_admin())
  );
-- 업체는 작성 중·검토 중에만 고친다. 공개 후 수정은 운영팀에 요청한다.
create policy "업체는 공개 전까지, 관리자는 언제나 수정" on public.kids_cafes for update to authenticated
  using ((status in ('draft', 'submitted') and (select public.is_seller_member(seller_id))) or (select public.is_admin()))
  with check ((status in ('draft', 'submitted') and (select public.is_seller_member(seller_id))) or (select public.is_admin()));

-- 신청서 만들기·제출·확인은 아래 함수로만 한다
revoke all on public.kids_cafes from anon, authenticated;
grant select on public.kids_cafes to anon, authenticated;
grant update (name, branch_name, summary, description, neighborhood_code, address, latitude, longitude, phone, booking_url,
              photos, opening_hours, prices, base_minutes, min_months, max_months, height_rule, guardian_rule, supplies,
              has_infant_zone, has_nursing_room, has_diaper_table, has_stroller_storage, parking_type, parking_note,
              play_facilities, food_info, party_info, benefit, refund_info, refund_url, owner_name, business_number,
              inspection_status, inspection_expires_at, insurance_status, insurance_expires_at, verified_at, notice, status)
  on public.kids_cafes to authenticated;

-- 공개 상태·안전 정보 확인·좌표는 관리자만. 업체가 내용을 고치면 페이지 확인을 다시 받는다.
-- 공개할 때는 업체 확인, 정보 확인 날짜, 입점 확정, 안전검사·보험 확인이 모두 있어야 한다.
create function public.guard_kids_cafe_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_api_request() and not public.is_admin() then
    if new.status is distinct from old.status
       or new.inspection_status is distinct from old.inspection_status
       or new.inspection_expires_at is distinct from old.inspection_expires_at
       or new.insurance_status is distinct from old.insurance_status
       or new.insurance_expires_at is distinct from old.insurance_expires_at
       or new.verified_at is distinct from old.verified_at
       or new.notice is distinct from old.notice
       or new.latitude is distinct from old.latitude
       or new.longitude is distinct from old.longitude then
      raise exception '공개 상태와 안전 정보 확인은 맘픽 운영팀만 바꿀 수 있어요';
    end if;
    if exists (select 1 from unnest(new.photos) p where p not like new.id::text || '/%' or p like '%..%') then
      raise exception '사진을 다시 올려 주세요';
    end if;
    new.owner_confirmed_at = null;
  end if;

  if new.status = 'published' and old.status is distinct from 'published' then
    if new.owner_confirmed_at is null then
      raise exception '업체가 완성된 페이지를 확인한 뒤 공개할 수 있어요';
    end if;
    if new.verified_at is null then
      raise exception '정보 확인 날짜를 먼저 입력해 주세요';
    end if;
    if not public.kids_cafe_is_open(new.status, new.inspection_status, new.inspection_expires_at,
                                    new.insurance_status, new.insurance_expires_at, new.seller_id) then
      raise exception '입점 확정과 안전검사·보험 확인(만료일 포함)을 먼저 해 주세요';
    end if;
    new.published_at = now();
  end if;

  new.updated_at = now();
  return new;
end;
$$;

create trigger kids_cafes_guard before update on public.kids_cafes
  for each row execute function public.guard_kids_cafe_update();
create trigger kids_cafes_log after insert or update or delete on public.kids_cafes
  for each row execute function public.log_admin_change();

-- ─────────────────────────────────────────────
-- 3. 운영팀만 보는 정보 (업체 담당자는 아래 함수로 자기 연락처만 읽고 고친다)
-- ─────────────────────────────────────────────
create table public.kids_cafe_private (
  cafe_id uuid primary key references public.kids_cafes (id) on delete cascade,
  manager_name text not null default '' check (char_length(manager_name) <= 30),
  manager_phone text not null default '' check (manager_phone ~ '^[0-9-]{0,20}$'),
  manager_email text not null default '' check (char_length(manager_email) <= 100),
  emergency_phone text not null default '' check (emergency_phone ~ '^[0-9-]{0,20}$'),  -- 사고 발생 시 연락처
  promotion_terms text not null default '' check (char_length(promotion_terms) <= 2000), -- 상호 홍보 합의 (운영팀 작성)
  consent_at timestamptz,                                                                -- 개인정보·사진 사용·사실 확인 동의
  review_message text not null default '' check (char_length(review_message) <= 500),   -- 운영팀 → 업체 안내 (업체에게 보임)
  admin_note text not null default '' check (char_length(admin_note) <= 2000)           -- 운영자 메모 (업체에게 안 보임)
);

alter table public.kids_cafe_private enable row level security;
create policy "관리자만 키즈카페 비공개 정보 보기" on public.kids_cafe_private for select to authenticated
  using ((select public.is_admin()));
create policy "관리자만 키즈카페 비공개 정보 수정" on public.kids_cafe_private for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.kids_cafe_private from anon, authenticated;
grant select on public.kids_cafe_private to authenticated;
grant update (manager_name, manager_phone, manager_email, emergency_phone, promotion_terms, review_message, admin_note)
  on public.kids_cafe_private to authenticated;

create trigger kids_cafe_private_log after insert or update or delete on public.kids_cafe_private
  for each row execute function public.log_admin_change();

-- ─────────────────────────────────────────────
-- 4. 입점 확정 후 제출 서류 (사업자등록증·안전검사 합격증·보험증권 등)
-- ─────────────────────────────────────────────
create table public.kids_cafe_documents (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.kids_cafes (id) on delete cascade,
  kind text not null check (kind in ('business_registration', 'business_report', 'inspection_certificate',
                                     'insurance_policy', 'food_permit', 'other')),
  path text not null unique check (char_length(path) <= 200),   -- kids-cafe-documents 저장소 경로
  file_name text not null default '' check (char_length(file_name) <= 120),
  expires_on date,                                              -- 업체가 적은 만료일 (운영팀이 대조)
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  checked_at timestamptz,                                       -- 운영팀 확인 시각
  created_at timestamptz not null default now(),
  check (path like cafe_id::text || '/%' and path not like '%..%')
);

create index kids_cafe_documents_cafe_idx on public.kids_cafe_documents (cafe_id);

-- 서류는 입점이 확정된(활동 중인) 업체의 담당자만 올린다
create function public.can_submit_kids_cafe_documents(p_cafe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.kids_cafes c
    join public.seller_members m on m.seller_id = c.seller_id
    join public.sellers s on s.id = c.seller_id
    where c.id = p_cafe and m.user_id = auth.uid() and s.status = 'active'
  );
$$;

revoke execute on function public.can_submit_kids_cafe_documents(uuid) from public, anon;
grant execute on function public.can_submit_kids_cafe_documents(uuid) to authenticated;

alter table public.kids_cafe_documents enable row level security;
create policy "업체 담당자·관리자가 서류 보기" on public.kids_cafe_documents for select to authenticated
  using ((select public.is_kids_cafe_member(cafe_id)) or (select public.is_admin()));
create policy "입점 확정 업체·관리자가 서류 올리기" on public.kids_cafe_documents for insert to authenticated
  with check ((select public.can_submit_kids_cafe_documents(cafe_id)) or (select public.is_admin()));
create policy "운영팀 확인 전 서류는 업체가, 관리자는 언제나 지우기" on public.kids_cafe_documents for delete to authenticated
  using ((checked_at is null and (select public.is_kids_cafe_member(cafe_id))) or (select public.is_admin()));
create policy "관리자가 서류 확인" on public.kids_cafe_documents for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.kids_cafe_documents from anon, authenticated;
grant select, delete on public.kids_cafe_documents to authenticated;
grant insert (cafe_id, kind, path, file_name, expires_on) on public.kids_cafe_documents to authenticated;
grant update (kind, expires_on, checked_at) on public.kids_cafe_documents to authenticated;

create trigger kids_cafe_documents_log after insert or update or delete on public.kids_cafe_documents
  for each row execute function public.log_admin_change();

-- ─────────────────────────────────────────────
-- 5. 사진·서류 저장소 (둘 다 비공개. 사진은 공개된 키즈카페에 실린 것만 누구나 볼 수 있다)
-- ─────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('kids-cafe-photos', 'kids-cafe-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('kids-cafe-documents', 'kids-cafe-documents', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

-- 경로는 "키즈카페 id/파일 이름" 한 단계만 쓴다. p_action: view / add / remove
create function public.kids_cafe_photo_allowed(p_name text, p_action text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  folders text[] := storage.foldername(p_name);
  cafe uuid;
begin
  if cardinality(folders) <> 1 or p_name like '%..%' then return false; end if;
  cafe := folders[1]::uuid;
  if public.is_admin() then return true; end if;
  if p_action = 'view' then
    return public.is_kids_cafe_member(cafe) or exists (
      select 1 from public.kids_cafes c
      where c.id = cafe and p_name = any (c.photos)
        and public.kids_cafe_is_open(c.status, c.inspection_status, c.inspection_expires_at,
                                     c.insurance_status, c.insurance_expires_at, c.seller_id)
    );
  end if;
  if not public.is_kids_cafe_member(cafe)
     or not exists (select 1 from public.kids_cafes where id = cafe and status in ('draft', 'submitted')) then
    return false;
  end if;
  if p_action = 'add' then
    return (select count(*) from storage.objects where bucket_id = 'kids-cafe-photos' and name like cafe::text || '/%') < 20;
  end if;
  return p_action = 'remove';
exception
  when invalid_text_representation then return false;
end;
$$;

create function public.kids_cafe_document_allowed(p_name text, p_action text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  folders text[] := storage.foldername(p_name);
  cafe uuid;
begin
  if cardinality(folders) <> 1 or p_name like '%..%' then return false; end if;
  cafe := folders[1]::uuid;
  if public.is_admin() then return true; end if;
  if p_action = 'view' then return public.is_kids_cafe_member(cafe); end if;
  if p_action = 'add' then
    return public.can_submit_kids_cafe_documents(cafe)
      and (select count(*) from storage.objects where bucket_id = 'kids-cafe-documents' and name like cafe::text || '/%') < 30;
  end if;
  return p_action = 'remove' and public.is_kids_cafe_member(cafe)
    and not exists (select 1 from public.kids_cafe_documents where path = p_name and checked_at is not null);
exception
  when invalid_text_representation then return false;
end;
$$;

revoke execute on function public.kids_cafe_photo_allowed(text, text) from public;
revoke execute on function public.kids_cafe_document_allowed(text, text) from public, anon;
grant execute on function public.kids_cafe_photo_allowed(text, text) to anon, authenticated;
grant execute on function public.kids_cafe_document_allowed(text, text) to authenticated;

create policy "키즈카페 사진 보기" on storage.objects for select to anon, authenticated
  using (bucket_id = 'kids-cafe-photos' and public.kids_cafe_photo_allowed(name, 'view'));
create policy "키즈카페 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'kids-cafe-photos' and public.kids_cafe_photo_allowed(name, 'add'));
create policy "키즈카페 사진 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'kids-cafe-photos' and public.kids_cafe_photo_allowed(name, 'remove'));
create policy "키즈카페 서류 보기" on storage.objects for select to authenticated
  using (bucket_id = 'kids-cafe-documents' and public.kids_cafe_document_allowed(name, 'view'));
create policy "키즈카페 서류 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'kids-cafe-documents' and public.kids_cafe_document_allowed(name, 'add'));
create policy "키즈카페 서류 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'kids-cafe-documents' and public.kids_cafe_document_allowed(name, 'remove'));

-- ─────────────────────────────────────────────
-- 6. 업체가 쓰는 함수: 신청서 시작 · 연락처 저장/읽기 · 제출 · 완성 페이지 확인
-- ─────────────────────────────────────────────

-- 신청서 시작: 키즈카페 업체(심사 중) + 연락처 + 신청자를 대표로 + 작성 중 신청서. 계정당 한 곳.
create function public.start_kids_cafe(
  p_name text,
  p_branch_name text,
  p_manager_name text,
  p_manager_phone text,
  p_manager_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_name text := trim(coalesce(p_name, ''));
  v_branch text := trim(coalesce(p_branch_name, ''));
  v_manager text := trim(coalesce(p_manager_name, ''));
  v_phone text := trim(coalesce(p_manager_phone, ''));
  v_email text := lower(trim(coalesce(p_manager_email, '')));
  new_seller uuid;
  new_cafe uuid;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  if exists (
    select 1 from public.seller_members m join public.sellers s on s.id = m.seller_id
    where m.user_id = uid and s.kind = 'kids_cafe'
  ) then
    raise exception '이미 작성한 입점 신청서가 있어요. 지점을 더 등록하려면 맘픽 운영팀에 문의해 주세요';
  end if;
  if char_length(v_name) not between 2 and 30 then raise exception '상호를 2~30자로 적어 주세요'; end if;
  if char_length(v_branch) > 20 then raise exception '지점명은 20자까지 적을 수 있어요'; end if;
  if char_length(v_manager) not between 1 and 30 then raise exception '담당자 이름을 적어 주세요'; end if;
  if v_phone !~ '^[0-9-]{8,20}$' then raise exception '담당자 휴대폰 번호를 확인해 주세요'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 100 then
    raise exception '담당자 이메일을 확인해 주세요';
  end if;

  insert into public.sellers (name, kind) values (left(trim(v_name || ' ' || v_branch), 40), 'kids_cafe')
  returning id into new_seller;
  insert into public.seller_contacts (seller_id, contact_email, contact_phone) values (new_seller, v_email, v_phone);
  insert into public.seller_members (seller_id, user_id, role) values (new_seller, uid, 'owner');
  insert into public.kids_cafes (seller_id, name, branch_name) values (new_seller, v_name, v_branch)
  returning id into new_cafe;
  insert into public.kids_cafe_private (cafe_id, manager_name, manager_phone, manager_email)
  values (new_cafe, v_manager, v_phone, v_email);
  return new_cafe;
exception
  when unique_violation then raise exception '같은 이름으로 신청한 업체가 있어요. 지점명을 함께 적어 주세요';
end;
$$;

-- 담당자·사고 연락처 저장 (공개 페이지와 관계없어 언제든 고칠 수 있다). 업체 연락처도 함께 맞춘다.
create function public.save_kids_cafe_contact(
  p_cafe uuid,
  p_manager_name text,
  p_manager_phone text,
  p_manager_email text,
  p_emergency_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_manager text := trim(coalesce(p_manager_name, ''));
  v_phone text := trim(coalesce(p_manager_phone, ''));
  v_email text := lower(trim(coalesce(p_manager_email, '')));
  v_emergency text := trim(coalesce(p_emergency_phone, ''));
begin
  if not public.is_kids_cafe_member(p_cafe) then raise exception '이 신청서를 고칠 권한이 없어요'; end if;
  if char_length(v_manager) not between 1 and 30 then raise exception '담당자 이름을 적어 주세요'; end if;
  if v_phone !~ '^[0-9-]{8,20}$' then raise exception '담당자 휴대폰 번호를 확인해 주세요'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 100 then
    raise exception '담당자 이메일을 확인해 주세요';
  end if;
  if v_emergency <> '' and v_emergency !~ '^[0-9-]{8,20}$' then raise exception '사고 연락처를 확인해 주세요'; end if;

  update public.kids_cafe_private
  set manager_name = v_manager, manager_phone = v_phone, manager_email = v_email, emergency_phone = v_emergency
  where cafe_id = p_cafe;
  update public.seller_contacts set contact_email = v_email, contact_phone = v_phone
  where seller_id = (select seller_id from public.kids_cafes where id = p_cafe);
end;
$$;

-- 업체가 볼 수 있는 비공개 정보 (운영자 메모는 빼고)
create function public.get_kids_cafe_contact(p_cafe uuid)
returns table (
  manager_name text,
  manager_phone text,
  manager_email text,
  emergency_phone text,
  promotion_terms text,
  consent_at timestamptz,
  review_message text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_kids_cafe_member(p_cafe) then raise exception '이 신청서를 볼 권한이 없어요'; end if;
  return query
    select p.manager_name, p.manager_phone, p.manager_email, p.emergency_phone, p.promotion_terms, p.consent_at, p.review_message
    from public.kids_cafe_private p where p.cafe_id = p_cafe;
end;
$$;

-- 제출: 필수 항목과 세 가지 동의를 확인하고 운영팀 검토로 넘긴다. 반려된 신청서는 보완 후 다시 제출한다.
create function public.submit_kids_cafe(
  p_cafe uuid,
  p_agree_privacy boolean,
  p_agree_photos boolean,
  p_agree_truth boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.kids_cafes;
  p public.kids_cafe_private;
  seller_status text;
  missing text;
begin
  if not public.is_kids_cafe_member(p_cafe) then raise exception '이 신청서를 제출할 권한이 없어요'; end if;
  select * into c from public.kids_cafes where id = p_cafe for update;
  select status into seller_status from public.sellers where id = c.seller_id;
  if c.status not in ('draft', 'submitted') then
    raise exception '이미 공개 단계로 넘어간 신청서예요. 수정은 맘픽 운영팀에 요청해 주세요';
  end if;
  if c.status = 'submitted' and seller_status <> 'rejected' then raise exception '이미 제출한 신청서예요'; end if;
  if not (coalesce(p_agree_privacy, false) and coalesce(p_agree_photos, false) and coalesce(p_agree_truth, false)) then
    raise exception '세 가지 확인에 모두 동의해 주세요';
  end if;

  select * into p from public.kids_cafe_private where cafe_id = p_cafe;
  missing := case
    when c.summary = '' then '한 줄 소개'
    when c.neighborhood_code is null then '동네'
    when c.address = '' then '주소'
    when c.phone = '' then '업체 전화번호'
    when cardinality(c.photos) < 3 then '사진(3장 이상)'
    when c.min_months is null or c.max_months is null then '이용 월령'
    when jsonb_typeof(c.prices -> 'child') is distinct from 'number' then '아이 기본 요금'
    when c.base_minutes is null then '기본 이용 시간'
    when not exists (
      select 1 from jsonb_each(c.opening_hours) e
      where e.key in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun') and jsonb_typeof(e.value) = 'object'
    ) then '영업시간'
    when c.guardian_rule = '' then '보호자 동반 기준'
    when c.parking_type is null then '주차'
    when c.refund_info = '' and c.refund_url = '' then '취소·환불 규정'
    when c.owner_name = '' then '대표자명'
    when c.business_number = '' then '사업자등록번호'
    when p.manager_name = '' or p.manager_phone = '' or p.manager_email = '' then '담당자 연락처'
  end;
  if missing is not null then raise exception '% 항목을 채워 주세요', missing; end if;

  update public.kids_cafes set status = 'submitted', submitted_at = now() where id = p_cafe;
  update public.kids_cafe_private set consent_at = now() where cafe_id = p_cafe;
  if seller_status = 'rejected' then
    update public.sellers set status = 'pending' where id = c.seller_id;
  end if;
end;
$$;

-- 업체가 공개 전 완성된 페이지(미리보기)와 상호 홍보 합의를 확인한다. 입점 확정 후에만.
create function public.confirm_kids_cafe(p_cafe uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_submit_kids_cafe_documents(p_cafe) then
    raise exception '입점이 확정된 뒤 확인할 수 있어요';
  end if;
  update public.kids_cafes set owner_confirmed_at = now() where id = p_cafe and status = 'submitted';
  if not found then raise exception '검토 중인 신청서만 확인할 수 있어요'; end if;
end;
$$;

revoke execute on function public.start_kids_cafe(text, text, text, text, text) from public, anon;
revoke execute on function public.save_kids_cafe_contact(uuid, text, text, text, text) from public, anon;
revoke execute on function public.get_kids_cafe_contact(uuid) from public, anon;
revoke execute on function public.submit_kids_cafe(uuid, boolean, boolean, boolean) from public, anon;
revoke execute on function public.confirm_kids_cafe(uuid) from public, anon;
grant execute on function public.start_kids_cafe(text, text, text, text, text) to authenticated;
grant execute on function public.save_kids_cafe_contact(uuid, text, text, text, text) to authenticated;
grant execute on function public.get_kids_cafe_contact(uuid) to authenticated;
grant execute on function public.submit_kids_cafe(uuid, boolean, boolean, boolean) to authenticated;
grant execute on function public.confirm_kids_cafe(uuid) to authenticated;

-- 트리거 함수는 외부에서 부르지 못하게 한다
revoke execute on function public.guard_kids_cafe_update() from public, anon, authenticated;

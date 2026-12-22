-- 적용 전에 관리자가 TOTP를 등록하고 복구 경로를 확인한다.
-- 본인 admin_users 행은 첫 로그인에서도 조회할 수 있다. 업무 권한은 2단계를 통과한 세션만 받는다.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(auth.jwt()->>'aal','')='aal2' and
    exists(select from public.admin_users where user_id=auth.uid());
$$;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated;

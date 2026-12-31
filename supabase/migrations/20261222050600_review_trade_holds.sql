-- 제한 목록·해제 함수는 2026-12-27 운영 배포 때 20261222050200 에 함께 들어갔다 (운영 적용 버전 기준).
-- 여기서는 등급·특권 차단만 남긴다.

-- 등급 갱신과 특권 신청은 다시 공개하기 전까지 실행하지 않는다. 기존 쿠폰 조회는 유지한다.
revoke execute on function public.apply_perk(text),public.refresh_my_level() from public,anon,authenticated;

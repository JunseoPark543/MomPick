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

-- 등급 갱신과 특권 신청은 다시 공개하기 전까지 실행하지 않는다. 기존 쿠폰 조회는 유지한다.
revoke execute on function public.apply_perk(text),public.refresh_my_level() from public,anon,authenticated;

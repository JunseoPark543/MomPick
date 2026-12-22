import { supabase } from '@/lib/supabase';

const referralKey = 'mompik:signup-guide';
export function validGuide(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function rememberGuide(member: string, partner: string) {
  if (!validGuide(partner)) return;
  try {
    sessionStorage.setItem(referralKey, JSON.stringify({ member, partner, at: Date.now() }));
  } catch {
    // 저장이 차단된 브라우저도 회원가입이 가능하다.
  }
}

export async function recordMemberActivity(member: string) {
  try {
    let partner: string | undefined;
    try {
      const raw = sessionStorage.getItem(referralKey);
      if (raw) {
        const item = JSON.parse(raw);
        if (item.member === member && Date.now() - item.at < 86400000 && validGuide(item.partner)) {
          partner = item.partner;
        } else {
          sessionStorage.removeItem(referralKey);
        }
      }
    } catch { /* 방문 집계만 진행 */ }
    const { error } = await supabase.rpc('record_member_week', { p_partner: partner });
    if (!error && partner) sessionStorage.removeItem(referralKey);
  } catch { /* 통계 오류는 이용을 막지 않는다. */ }
}

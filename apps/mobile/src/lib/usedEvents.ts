import { isUsedInventoryEnabled } from '@/constants/launch';
import { supabase } from '@/lib/supabase';

type UsedEvent = 'ai_result_edited' | 'listing_draft_created' | 'recommendation_shown' |
  'recommendation_acted' | 'recommendation_dismissed' | 'switch_plan_started';

export async function trackUsedEvent(kind: UsedEvent) {
  if (!isUsedInventoryEnabled) return;
  try {
    await supabase.rpc('record_used_event', { p_kind: kind });
  } catch {
    // 통신이 끊겨도 기록 때문에 회원의 실제 작업을 막지 않는다.
  }
}

export async function trackRegistrationTime(kind: 'owned' | 'listing', startedAt: number) {
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  if (!isUsedInventoryEnabled || seconds < 0 || seconds > 86400) return;
  try {
    await supabase.rpc('record_used_registration_time', { p_kind: kind + '_registration_timed', p_seconds: seconds });
  } catch { /* 등록 시간은 연결되어 있을 때만 집계한다. */ }
}

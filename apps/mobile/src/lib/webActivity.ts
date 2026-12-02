import { getDailyWebVisitKey } from '@mompick/shared';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

function isBuyerWeb() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hostname === 'app.mompik.com';
}

export async function recordBuyerWebVisit() {
  if (!isBuyerWeb()) return;
  const key = await getDailyWebVisitKey();
  if (key) await supabase.rpc('record_web_activity', { p_kind: 'buyer_visit', p_visit_key: key });
}

export async function recordBuyerWebLogin() {
  if (isBuyerWeb()) await supabase.rpc('record_web_activity', { p_kind: 'buyer_login' });
}

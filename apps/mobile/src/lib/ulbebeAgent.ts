import { validateAction, type AgentAction } from '../../../../supabase/functions/ulbebe-agent/actions';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import { deleteUsedImages, uploadUsedImage } from '@/lib/used';

export type ChatMessage = { role: 'user' | 'assistant'; text: string };
export type { AgentAction };

export async function ulbebeEnabled(): Promise<boolean> {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', 'ulbebe_chat_enabled').maybeSingle();
  if (error) throw error;
  return data?.value === true;
}

async function currentUserId() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user.id) throw new Error('로그인 후 이용해 주세요.');
  return session.user.id;
}

export async function askUlbebe(messages: ChatMessage[], imageBase64: string | null): Promise<{ reply: string; action: AgentAction | null }> {
  await currentUserId();
  const { data, error } = await supabase.functions.invoke('ulbebe-agent', {
    body: { messages: messages.slice(-12), photoAttached: imageBase64 !== null, ...(imageBase64 !== null && { imageBase64 }) },
    timeout: 45000,
  });
  if (error instanceof FunctionsHttpError) {
    if (error.context.status === 401) throw new Error('로그인 정보를 확인한 뒤 다시 시도해 주세요.');
    if (error.context.status === 413) throw new Error('사진이 너무 커요. 다른 사진을 선택해 주세요.');
    if (error.context.status === 429) throw new Error('오늘 사용할 수 있는 대화 횟수를 모두 썼어요.');
    if (error.context.status === 503) throw new Error('울베베를 잠시 이용할 수 없어요. 나중에 다시 시도해 주세요.');
  }
  if (error || !data || typeof data.reply !== 'string') throw new Error('울베베가 답변하지 못했어요. 잠시 후 다시 시도해 주세요.');
  const action = data.action == null ? null : validateAction(data.action);
  if (data.action != null && !action) throw new Error('등록 정보를 확인하지 못했어요. 다시 말씀해 주세요.');
  return { reply: data.reply, action };
}

export async function publishUlbebeAction(action: AgentAction, photoUri: string | null, requestId: string) {
  const userId = await currentUserId();
  if (!await ulbebeEnabled()) throw new Error('울베베를 잠시 이용할 수 없어요.');
  if (action.type === 'community') {
    const row = { board: action.board, category: action.category, title: action.title, body: action.body, agent_request_id: requestId };
    const { data, error } = await supabase.from('posts').insert(row).select('id').single();
    if (error || !data) throw new Error('게시 결과를 확인할 수 없어요. 동네 게시판을 확인한 뒤 다시 시도해 주세요.');
    return { type: 'community' as const, id: data.id };
  }
  if (action.category === 'carseat' || action.category === 'feeding') {
    throw new Error('이 품목은 사용 기간과 리콜 여부 확인이 필요해요. 중고 탭의 직접 등록하기를 이용해 주세요.');
  }
  if (!photoUri) throw new Error('중고 물품 사진을 첨부해 주세요.');
  const path = await uploadUsedImage(userId, photoUri);
  if (await currentUserId() !== userId) {
    await deleteUsedImages([path]).catch(() => undefined);
    throw new Error('로그인 상태가 바뀌었어요. 다시 시도해 주세요.');
  }
  const row = { title: action.title, description: action.description, category: action.category, price: action.price, condition: action.condition, image_paths: [path], safe_pay_available: false, agent_request_id: requestId };
  const { data, error } = await supabase.from('used_items').insert(row).select('id').single();
  if (error || !data) {
    // 네트워크가 끊기면 이미 저장되었을 수 있으므로 사진을 임의로 지우거나 재등록하지 않는다.
    if (error && /^[0-9A-Z]{5}$/.test(error.code) && error.code !== '23505') await deleteUsedImages([path]).catch(() => undefined);
    throw new Error('등록 결과를 확인할 수 없어요. 내 거래에서 확인한 뒤 다시 시도해 주세요.');
  }
  return { type: 'used' as const, id: data.id };
}

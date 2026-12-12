import { validateAction, type AgentAction } from '../../../../supabase/functions/ulbebe-agent/actions';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import { deleteUsedImages, uploadUsedImage } from '@/lib/used';

export type ChatMessage = { role: 'user' | 'assistant'; text: string };

// 로컬 DB 외의 주소에는 실수로 채팅이나 게시 요청을 보내지 않는다.
export function localAgentAvailable() {
  if (!__DEV__ || process.env.EXPO_PUBLIC_ULBEBE_LOCAL_ENABLED !== '1') return false;
  try {
    const url = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '');
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  } catch { return false; }
}

async function currentUserId() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user.id) throw new Error('로그인 후 이용해 주세요.');
  return session.user.id;
}

export async function askUlbebe(messages: ChatMessage[], imageBase64: string | null): Promise<{ reply: string; action: AgentAction | null }> {
  if (!localAgentAvailable()) throw new Error('로컬 울베베 서버를 연결해 주세요.');
  await currentUserId();
  const { data, error } = await supabase.functions.invoke('ulbebe-agent', {
    body: { messages: messages.slice(-12), photoAttached: imageBase64 !== null, ...(imageBase64 !== null && { imageBase64 }) },
    timeout: 45000,
  });
  if (error instanceof FunctionsHttpError) {
    if (error.context.status === 401) throw new Error('로그인 정보를 확인한 뒤 다시 시도해 주세요.');
    if (error.context.status === 413) throw new Error('사진이 너무 커요. 다른 사진을 선택해 주세요.');
    if (error.context.status === 429) throw new Error('오늘 사용할 수 있는 대화 횟수를 모두 썼어요.');
  }
  if (error || !data || typeof data.reply !== 'string') throw new Error('울베베가 답변하지 못했어요. 잠시 후 다시 시도해 주세요.');
  const action = data.action == null ? null : validateAction(data.action);
  if (data.action != null && !action) throw new Error('등록 정보를 확인하지 못했어요. 다시 말씀해 주세요.');
  return { reply: data.reply, action };
}

export async function publishUlbebeAction(action: AgentAction, photoUri: string | null, requestId: string) {
  if (!localAgentAvailable()) throw new Error('로컬 울베베 서버를 연결해 주세요.');
  const userId = await currentUserId();
  if (action.type === 'community') {
    const row = { board: action.board, category: action.category, title: action.title, body: action.body, agent_request_id: requestId };
    const { data, error } = await supabase.from('posts').insert(row).select('id').single();
    if (error || !data) throw new Error('게시 결과를 확인할 수 없어요. 동네 게시판을 확인한 뒤 다시 시도해 주세요.');
    return { type: 'community' as const, id: data.id };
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

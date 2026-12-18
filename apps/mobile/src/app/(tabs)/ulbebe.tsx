import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ElementRef } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import TopBar from '@/components/TopBar';
import UlbebeComingSoon from '@/components/UlbebeComingSoon';
import { isUlbebePreparing } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { BOARD_LABELS, CATEGORY_LABELS } from '@/lib/posts';
import { askUlbebe, publishUlbebeAction, ulbebeEnabled, type AgentAction, type ChatMessage } from '@/lib/ulbebeAgent';
import { CONDITION_LABELS, USED_CATEGORY_LABELS } from '@/lib/used';
import { prepareProductPhoto } from '@/lib/usedPhotoAnalysis';

type DisplayMessage = ChatMessage & { link?: { type: 'community' | 'used'; id: string } };
type ProductPhoto = { uri: string; imageBase64: string };

export default function UlbebeScreen() {
  return isUlbebePreparing ? <UlbebeComingSoon /> : <UlbebeChatScreen />;
}

function UlbebeChatScreen() {
  const { session, isLoading } = useAuth();
  const [availability, setAvailability] = useState<'checking' | 'enabled' | 'disabled' | 'error'>('checking');
  const [focused, setFocused] = useState(false);
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => { setAvailability('checking'); setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => {
    if (!focused || !session?.user.id) return;
    let active = true;
    void ulbebeEnabled().then((enabled) => {
      if (active) setAvailability(enabled ? 'enabled' : 'disabled');
    }).catch(() => { if (active) setAvailability('error'); });
    return () => { active = false; };
  }, [focused, session?.user.id, retry]);
  if (isLoading || (session && availability === 'checking')) return <View style={styles.container}>
    <TopBar><Text accessibilityRole="header" style={styles.title}>울베베</Text></TopBar>
    <ActivityIndicator color={colors.primary} style={styles.loading} />
  </View>;
  if (session && availability !== 'enabled') return <View style={styles.container}>
    <TopBar><Text accessibilityRole="header" style={styles.title}>울베베</Text></TopBar>
    <View style={styles.login}><Ionicons name="hourglass-outline" size={32} color={colors.primary} /><Text style={styles.loginText}>{availability === 'error' ? '울베베 상태를 확인하지 못했어요.' : '울베베는 지금 준비 중이에요.'}</Text>
      <Pressable accessibilityRole="button" style={styles.loginButton} onPress={() => { setAvailability('checking'); setRetry((value) => value + 1); }}><Text style={styles.loginButtonText}>다시 확인</Text></Pressable>
    </View>
  </View>;
  return <UlbebeChat key={session?.user.id ?? 'guest'} loggedIn={!!session} isLoading={isLoading} />;
}

function UlbebeChat({ loggedIn, isLoading }: { loggedIn: boolean; isLoading: boolean }) {
  const [messages, setMessages] = useState<DisplayMessage[]>([{ role: 'assistant', text: '안녕하세요! 동네 글을 쓰거나 중고 물품을 등록할 때 도와드릴게요.' }]);
  const [context, setContext] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [photo, setPhoto] = useState<ProductPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<AgentAction | null>(null);
  const [publicationUncertain, setPublicationUncertain] = useState(false);
  const sending = useRef(false);
  const mounted = useRef(true);
  const scroll = useRef<ElementRef<typeof ScrollView>>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function pickPhoto() {
    if (busy) return;
    setBusy(true);
    try {
      const selected = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (selected.canceled || !selected.assets[0]) return;
      if (photo) {
        setPhoto(null);
        setContext([]);
      }
      const uri = selected.assets[0].uri;
      const imageBase64 = await prepareProductPhoto(uri);
      if (!mounted.current) return;
      setPhoto({ uri, imageBase64 });
      if (photo) setMessages((items) => [...items, { role: 'assistant', text: '새 사진을 기준으로 다시 도와드릴게요. 가격과 상태를 알려주세요.' }]);
    } catch {
      if (mounted.current) setMessages((items) => [...items, { role: 'assistant', text: '사진을 준비하지 못했어요. 물품이 잘 보이는 다른 사진을 선택해 주세요.' }]);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function send() {
    const text = input.trim() || (photo ? '사진을 첨부했어요.' : '');
    if (!text || sending.current || !loggedIn || publicationUncertain) return;
    sending.current = true;
    setBusy(true);
    setInput('');
    const next: ChatMessage[] = [...context, { role: 'user', text }];
    setMessages((items) => [...items, { role: 'user', text }]);
    try {
      const result = await askUlbebe(next, photo?.imageBase64 ?? null);
      if (!mounted.current) return;
      if (result.action) {
        const reply = '작성한 내용을 확인해 주세요. 등록 버튼을 누르면 게시돼요.';
        setMessages((items) => [...items, { role: 'assistant', text: reply }]);
        setContext([...next, { role: 'assistant' as const, text: reply }].slice(-11));
        setPending(result.action);
      } else {
        setMessages((items) => [...items, { role: 'assistant', text: result.reply }]);
        setContext([...next, { role: 'assistant' as const, text: result.reply }].slice(-11));
      }
    } catch (error) {
      if (mounted.current) {
        setMessages((items) => [...items, { role: 'assistant', text: error instanceof Error ? error.message : '처리하지 못했어요. 다시 시도해 주세요.' }]);
        setContext(next.slice(-11));
      }
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function confirmPublication() {
    if (!pending || sending.current || publicationUncertain) return;
    sending.current = true;
    setBusy(true);
    try {
      if (!globalThis.crypto?.randomUUID) throw new Error('안전한 등록 요청을 만들지 못했어요.');
      const posted = await publishUlbebeAction(pending, photo?.uri ?? null, globalThis.crypto.randomUUID());
      if (!mounted.current) return;
      setMessages((items) => [...items, { role: 'assistant', text: posted.type === 'community' ? '동네 글을 올렸어요.' : '중고 물품을 올렸어요. 직거래로 등록했어요.', link: posted }]);
      setPending(null);
      setContext([]);
      if (posted.type === 'used') setPhoto(null);
    } catch (error) {
      if (mounted.current) {
        setPublicationUncertain(true);
        setPending(null);
        setMessages((items) => [...items, { role: 'assistant', text: error instanceof Error ? error.message : '등록 결과를 확인하지 못했어요.' }]);
      }
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <View style={styles.container}>
    <TopBar><Text accessibilityRole="header" style={styles.title}>울베베</Text></TopBar>
    {isLoading ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : !loggedIn ? <View style={styles.login}>
      <Text style={styles.loginText}>로그인하고 울베베와 대화해 보세요.</Text>
      <Pressable accessibilityRole="button" style={styles.loginButton} onPress={() => router.push('/login')}><Text style={styles.loginButtonText}>로그인하기</Text></Pressable>
    </View> : <>
      <ScrollView ref={scroll} style={styles.messages} contentContainerStyle={styles.messagesContent} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        <Text style={styles.privacy}>대화와 물품 사진은 답변과 글 작성을 위해 Google Gemini에 전달돼요. 아이 이름·건강 정보는 입력하지 말고, 사람이나 개인정보가 나오지 않은 물품 사진만 골라 주세요.</Text>
        {messages.map((message, index) => <View key={index} style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}>
          <Text style={message.role === 'user' ? styles.userText : styles.assistantText}>{message.text}</Text>
          {message.link && <Pressable accessibilityRole="link" onPress={() => message.link?.type === 'community'
            ? router.push({ pathname: '/post/[id]', params: { id: message.link.id } })
            : router.push({ pathname: '/used/[id]', params: { id: message.link!.id } })}><Text style={styles.link}>등록한 글 보기 →</Text></Pressable>}
        </View>)}
        {pending && <View style={styles.review}>
          <Text style={styles.reviewTitle}>등록할 내용 확인</Text>
          <Text style={styles.assistantText}>제목: {pending.title}</Text>
          <Text style={styles.assistantText}>내용: {pending.type === 'used' ? pending.description : pending.body}</Text>
          {pending.type === 'community' && <Text style={styles.assistantText}>게시판: {BOARD_LABELS[pending.board]}{'\n'}분류: {CATEGORY_LABELS[pending.category]}</Text>}
          {pending.type === 'used' && <Text style={styles.assistantText}>가격: {pending.price.toLocaleString()}원{'\n'}상태: {CONDITION_LABELS[pending.condition]}{'\n'}분류: {USED_CATEGORY_LABELS[pending.category]}{'\n'}거래 방식: 직거래</Text>}
          <View style={styles.reviewButtons}>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.reviewCancel} onPress={() => { setPending(null); setMessages((items) => [...items, { role: 'assistant', text: '어떻게 고칠지 말씀해 주세요.' }]); }}><Text style={styles.reviewCancelText}>다시 작성</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.loginButton} onPress={() => { void confirmPublication(); }}><Text style={styles.loginButtonText}>{busy ? '등록 중…' : '확인하고 등록'}</Text></Pressable>
          </View>
        </View>}
        {busy && <Text style={styles.privacy}>울베베가 처리하고 있어요…</Text>}
      </ScrollView>
      {photo && <View style={styles.photoRow}><Image source={{ uri: photo.uri }} style={styles.photo} alt="첨부한 물품 사진" accessibilityLabel="첨부한 물품 사진" /><Text style={styles.photoLabel}>중고 물품 사진</Text><Pressable onPress={() => { setPhoto(null); setContext([]); }} disabled={busy || !!pending} accessibilityRole="button" accessibilityLabel="사진 제거"><Ionicons name="close-circle" size={25} color={colors.textMuted} /></Pressable></View>}
      {publicationUncertain ? <View style={styles.notice}><Text style={styles.noticeText}>중복 등록을 막기 위해 입력을 멈췄어요. 게시판이나 내 거래에서 등록 여부를 먼저 확인해 주세요.</Text></View> : !pending && <View style={styles.composer}>
        <Pressable onPress={pickPhoto} disabled={busy} accessibilityRole="button" accessibilityLabel="물품 사진 첨부" style={styles.attach}><Ionicons name="camera-outline" size={26} color={colors.primary} /></Pressable>
        <TextInput style={styles.input} value={input} onChangeText={setInput} placeholder="울베베에게 부탁해 보세요" placeholderTextColor={colors.textMuted} maxLength={1000} multiline editable={!busy} />
        <Pressable onPress={() => { void send(); }} disabled={busy || (!input.trim() && !photo)} accessibilityRole="button" accessibilityLabel="메시지 보내기" style={[styles.send, (busy || (!input.trim() && !photo)) && styles.disabled]}><Ionicons name="arrow-up" size={23} color="#FFFFFF" /></Pressable>
      </View>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  notice: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.primarySoft },
  noticeText: { color: colors.text, fontSize: 14 },
  loading: { flex: 1 },
  login: { flex: 1, padding: 24, justifyContent: 'center', alignItems: 'center', gap: 18 },
  loginText: { fontSize: 17, color: colors.text },
  loginButton: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 },
  loginButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  messages: { flex: 1 },
  messagesContent: { padding: 16, gap: 12 },
  privacy: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  bubble: { maxWidth: '88%', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.primary },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  userText: { color: '#FFFFFF', fontSize: 16, lineHeight: 23 },
  assistantText: { color: colors.text, fontSize: 16, lineHeight: 23 },
  review: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 16, gap: 10 },
  reviewTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  reviewButtons: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  reviewCancel: { paddingVertical: 14, paddingHorizontal: 14 },
  reviewCancelText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  link: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.surface },
  photo: { width: 48, height: 48, borderRadius: 8 },
  photoLabel: { flex: 1, color: colors.text },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  attach: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, color: colors.text, fontSize: 16 },
  send: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  disabled: { opacity: 0.4 },
});

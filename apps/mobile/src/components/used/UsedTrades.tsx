import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { formatWon } from '@/lib/format';
import { importOwnedPurchase } from '@/lib/ownedItems';
import { STATUS_LABELS } from '@/lib/used';
import { listMyTrades, setTradePrice, TRADE_PAGE_SIZE, type Trade } from '@/lib/usedTrades';

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, disabled && s.dim]}>
    <Text style={s.buttonText}>{label}</Text></Pressable>;
}

function TradeCard({ trade, buyer, reload, openOwned }: {
  trade: Trade; buyer: boolean; reload: () => void; openOwned: (id: string) => void;
}) {
  const [amount, setAmount] = useState(trade.finalPrice?.amount.toString() ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const active = useRef(false);
  useFocusEffect(useCallback(() => { active.current = true; return () => { active.current = false; }; }, []));

  async function submit(action: 'price' | 'import') {
    if (pending.current) return;
    setError('');
    const value = buyer ? trade.finalPrice?.amount : Number(amount);
    if (action === 'price' && (value == null || (!buyer && !/^\d+$/.test(amount)) || value < 0 || value > 100000000)) {
      setError('0원부터 1억 원 사이의 금액을 입력해 주세요.'); return;
    }
    pending.current = true; setBusy(true);
    try {
      if (action === 'import') {
        const id = await importOwnedPurchase(trade.id);
        if (active.current) openOwned(id);
      } else {
        await setTradePrice(trade.id, value!, buyer);
        if (active.current) reload();
      }
    } catch {
      if (active.current) setError('저장하지 못했어요. 목록을 새로고침해 현재 거래 상태와 금액을 확인해 주세요.');
    } finally { pending.current = false; if (active.current) setBusy(false); }
  }
  const price = trade.finalPrice;
  return <View style={s.card}>
    <Text style={s.caption}>{buyer ? '내가 구매한 상품' : '내가 등록한 상품'} · {STATUS_LABELS[trade.status]}</Text>
    <Text style={s.name}>{trade.title}</Text>
    <Text style={s.body}>판매 희망가 {formatWon(trade.price)}</Text>
    <Button label="판매글 보기" onPress={() => router.push({ pathname: '/used/[id]', params: { id: trade.id } })} />
    {trade.status === 'sold' && trade.sold_at && trade.buyer_id && <>
      {price?.confirmed_at ? <Text style={s.name}>양측 확인 거래 금액 {formatWon(price.amount)}</Text> : <>
        <Text style={s.body}>{price ? `구매자 확인 대기 · ${formatWon(price.amount)}` :
          buyer ? '판매자가 실제 거래 금액을 입력하면 여기에서 확인할 수 있어요.' : '실제로 받은 금액을 입력해 주세요.'}</Text>
        {!buyer && <TextInput value={amount} onChangeText={setAmount} maxLength={9} keyboardType="number-pad"
          editable={!busy} accessibilityLabel="실제 거래 금액 원" placeholder="거래 금액 (원)" style={s.input} />}
        {(!buyer || price) && <Button disabled={busy} label={buyer ? `${formatWon(price!.amount)}에 거래했어요` : '구매자에게 금액 확인 요청'}
          onPress={() => { void submit('price'); }} />}
      </>}
      {buyer && <Button label="구매한 상품을 내 보관함에 담기" disabled={busy} onPress={() => { void submit('import'); }} />}
    </>}
    {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
  </View>;
}

export function UsedTrades({ openOwned }: { openOwned: (id: string) => void }) {
  const { session, isLoading } = useAuth();
  const [side, setSide] = useState<'sell' | 'buy'>('sell');
  if (isLoading) return <ActivityIndicator accessibilityLabel="로그인 상태 확인 중" />;
  return <View style={s.page}><Text accessibilityRole="header" style={s.title}>내 거래</Text>
    {session ? <>
      <Button label="거래 채팅 보기" onPress={() => router.push('/chats')} />
      <View style={s.row}>{(['sell','buy'] as const).map(value => <Pressable accessibilityRole="button"
        aria-pressed={value === side} key={value} onPress={() => setSide(value)} style={[s.button, value === side && s.selected]}>
        <Text style={s.buttonText}>{value === 'sell' ? '판매 내역' : '구매 내역'}</Text></Pressable>)}</View>
      <History key={session.user.id + side} member={session.user.id} side={side} openOwned={openOwned} />
    </> : <><Text style={s.body}>로그인하면 판매·구매 기록과 거래 채팅을 볼 수 있어요.</Text>
      <Button label="로그인하기" onPress={() => router.push('/login')} /></>}
  </View>;
}

function History({ member, side, openOwned }: { member: string; side: 'sell' | 'buy'; openOwned: (id: string) => void }) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof listMyTrades>> | null>(null);
  const [error, setError] = useState(false);
  const latest = useRef(0);
  const reload = useCallback(() => {
    const version = ++latest.current;
    setError(false); setResult(null);
    listMyTrades(member, side, page * TRADE_PAGE_SIZE).then(data => { if (version === latest.current) setResult(data); })
      .catch(() => { if (version === latest.current) setError(true); });
  }, [member, page, side]);
  useFocusEffect(useCallback(() => {
    reload();
    return () => { latest.current++; };
  }, [reload]));
  return <View style={s.list}>
    {error ? <Text accessibilityRole="alert" style={s.error}>거래 내역을 불러오지 못했어요.</Text> :
      !result ? <ActivityIndicator accessibilityLabel="거래 내역 불러오는 중" /> :
      result.rows.length === 0 ? <Text style={s.body}>{side === 'sell' ? '등록한 판매글이 없어요.' : '완료된 구매가 없어요.'}</Text> :
      result.rows.map(trade => <TradeCard key={trade.id} trade={trade} buyer={side === 'buy'} reload={reload} openOwned={openOwned} />)}
    <View style={s.row}><Button label="목록 새로고침" onPress={reload} />
      {page > 0 && <Button label="이전 거래" onPress={() => setPage(page - 1)} />}
      {result?.hasMore && <Button label="다음 거래" onPress={() => setPage(page + 1)} />}</View>
  </View>;
}
const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 32, gap: 12 }, title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  card: { padding: 14, gap: 8, borderRadius: 15, borderWidth: 1, borderColor: colors.border },
  list: { gap: 12 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  caption: { color: colors.textMuted, fontSize: 13 }, body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' }, selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  button: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#963A44', fontSize: 14, fontWeight: '700' }, dim: { opacity: 0.6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, minHeight: 44, paddingHorizontal: 10, color: colors.text },
  error: { color: '#9D3642', fontSize: 14 },
});

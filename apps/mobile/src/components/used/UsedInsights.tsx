import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { formatWon } from '@/lib/format';
import { USED_CATEGORIES, USED_CATEGORY_LABELS, usedImageUrl, type UsedCategory } from '@/lib/used';
import { trackUsedEvent } from '@/lib/usedEvents';
import { changeUsedInsights, loadOwnedPrices, loadUsedInsights, type InsightChange, type PriceInfo, type UsedInsightsData } from '@/lib/usedInsights';

type Props = { onLogin: () => void; onOpenOwned: (id?: string) => void; onPrepareSale: (id: string) => void };

function Button({ label, onPress, primary, disabled, selected }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean; selected?: boolean;
}) {
  return <Pressable accessibilityRole="button" aria-pressed={selected} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, selected && s.selected, primary && s.primary, (pressed || disabled) && s.dim]}>
    <Text style={[s.buttonText, selected && s.accent, primary && s.white]}>{label}</Text>
  </Pressable>;
}

function Prices({ date, prices }: { date: string; prices: PriceInfo }) {
  return <View style={s.prices}>
    <Text style={s.label}>같은 브랜드·모델의 맘픽 가격</Text>
    {(['closed', 'asking'] as const).map(kind => {
      const stat = prices[kind];
      const label = kind === 'closed' ? '양측 확인 실거래가' : '판매 중인 매물 희망가';
      return <View key={kind} style={s.lines}>
        <Text style={s.body}>{label} · {stat ? `중앙값 ${formatWon(stat.median)}` : '자료 부족'}</Text>
        {stat && <Text style={s.hint}>{stat.count}건 · {formatWon(stat.low)} ~ {formatWon(stat.high)}</Text>}
      </View>;
    })}
    <Text style={s.hint}>{date} 기준 최근 90일 · 종류별 5건 이상일 때 표시해요. 상태와 구성품에 따라 실제 금액은 달라져요.</Text>
  </View>;
}

export function OwnedPriceSummary({ ownedId }: { ownedId: string }) {
  const [response, setResponse] = useState<{ id: string; value: Awaited<ReturnType<typeof loadOwnedPrices>> | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadOwnedPrices(ownedId).then(value => { if (active) setResponse({ id: ownedId, value }); })
      .catch(() => { if (active) setResponse({ id: ownedId, value: null }); });
    return () => { active = false; };
  }, [ownedId, attempt]);
  if (response?.id === ownedId) {
    if (response.value) return <Prices {...response.value} />;
    return <Button label="가격 정보 다시 불러오기" onPress={() => { setResponse(null); setAttempt(v => v + 1); }} />;
  }
  return <ActivityIndicator accessibilityLabel="가격 정보를 불러오는 중" color={colors.primary} />;
}

function Filters({ settings, busy, save }: {
  settings: UsedInsightsData['settings']; busy: boolean; save: (change: InsightChange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [budget, setBudget] = useState('');
  const [category, setCategory] = useState<UsedCategory | null>(null);
  const [invalid, setInvalid] = useState(false);
  function toggle() {
    setBudget(settings.maxPrice == null ? '' : String(settings.maxPrice));
    setCategory(settings.category); setInvalid(false); setOpen(!open);
  }
  function submit() {
    if (budget && (!/^\d+$/.test(budget) || Number(budget) > 100000000)) { setInvalid(true); return; }
    save({ action: 'preferences', maxPrice: budget ? Number(budget) : null, category });
    setOpen(false);
  }
  return <View style={s.card}>
    <View style={s.headerRow}><View style={s.grow}><Text style={s.label}>내 추천 조건</Text>
      <Text style={s.hint}>{settings.category ? USED_CATEGORY_LABELS[settings.category] : '모든 분류'} · {settings.maxPrice == null ? '예산 제한 없음' : `${formatWon(settings.maxPrice)} 이하`}</Text>
    </View><Button label={open ? '닫기' : '조건 변경'} onPress={toggle} disabled={busy} /></View>
    {open && <>
      <Text style={s.body}>구매 예산 상한</Text>
      <TextInput accessibilityLabel="구매 예산 상한 원" value={budget} onChangeText={setBudget} keyboardType="numeric"
        maxLength={10} style={s.input} placeholder="제한이 없으면 비워 두세요" placeholderTextColor={colors.textMuted} />
      <View style={s.row}>{([null, ...USED_CATEGORIES.filter(c => c !== 'carseat')]).map(c => <Button key={c ?? 'any'}
        label={c ? USED_CATEGORY_LABELS[c] : '전체'} selected={category === c} onPress={() => setCategory(c)} />)}</View>
      {invalid && <Text accessibilityRole="alert" style={s.error}>0원부터 1억 원 사이의 숫자를 입력해 주세요.</Text>}
      <Button label="추천 조건 저장" primary disabled={busy} onPress={submit} />
    </>}
  </View>;
}

function InsightsForMember({ onOpenOwned, onPrepareSale }: Pick<Props, 'onOpenOwned' | 'onPrepareSale'>) {
  const [data, setData] = useState<UsedInsightsData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [showPrices, setShowPrices] = useState(false);
  const shown = useRef(new Set<string>());
  const request = useRef(0);
  const saving = useRef(false);

  const load = useCallback(async (owned?: string) => {
    const version = ++request.current;
    setError(''); setBusy(true);
    try {
      const fresh = await loadUsedInsights(owned);
      if (request.current === version) setData(fresh);
    } catch {
      if (request.current === version) { setData(null); setError('추천을 불러오지 못했어요.'); }
    } finally { if (request.current === version) setBusy(false); }
  }, []);
  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current += 1; };
  }, [load]));

  async function save(change: InsightChange) {
    if (saving.current) return;
    saving.current = true;
    const version = ++request.current;
    setBusy(true); setError('');
    try {
      const fresh = await changeUsedInsights(change, data?.source?.id);
      if (change.action === 'plan') void trackUsedEvent('switch_plan_started');
      if (change.action === 'hide') void trackUsedEvent('recommendation_dismissed');
      if (request.current === version) setData(fresh);
    } catch (e) {
      if (request.current === version) setError(e instanceof Error ? e.message : '저장하지 못했어요.');
    } finally {
      saving.current = false;
      if (request.current === version) setBusy(false);
    }
  }

  const candidate = data?.plan ? data.plan.candidate : data?.candidates.find(c => c.id === choice) ?? data?.candidates[0];
  const candidateId = candidate?.id;
  useEffect(() => {
    if (candidateId && !shown.current.has(candidateId)) {
      shown.current.add(candidateId);
      void trackUsedEvent('recommendation_shown');
    }
  }, [candidateId]);

  if (!data) return <View style={s.page}>{error ? <>
    <Text accessibilityRole="alert" style={s.error}>{error}</Text><Button label="다시 불러오기" onPress={() => { void load(); }} />
  </> : <ActivityIndicator color={colors.primary} accessibilityLabel="추천을 불러오는 중" />}</View>;

  const { source, plan, month, prompt } = data;
  const recovery = source?.prices.closed?.median;
  const difference = candidate && recovery != null ? candidate.price - recovery : null;
  function openCandidate() {
    if (!candidate) return;
    void trackUsedEvent('recommendation_acted');
    router.push({ pathname: '/used/[id]', params: { id: candidate.id } });
  }
  return <View style={s.page}>
    <View style={s.hero}><Ionicons name="sparkles" color={colors.primary} size={25} />
      <Text accessibilityRole="header" style={s.title}>MOMPIK Switch</Text></View>
    <Text style={s.body}>사용하지 않는 내 용품과 다음에 살 중고 매물을 비교해 보세요.</Text>
    {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <View style={s.card}>
      <Text style={s.stage}>{plan ? '내 교체 계획 · 판매할 용품' : '판매할 내 용품'}</Text>
      {source ? <>
        <Text style={s.itemTitle}>{source.title}</Text>
        <Text style={s.hint}>{[source.brand,source.model].filter(Boolean).join(' · ') || '확인한 브랜드·모델 없음'}</Text>
        <Text style={s.cash}>{recovery != null ? `예상 판매 회수액 ${formatWon(recovery)}` : '예상 회수액을 계산할 자료가 부족해요'}</Text>
        {!plan && data.sources.length > 1 && <View style={s.row}>{data.sources.map(item =>
          <Button key={item.id} label={item.title} selected={item.id === source.id} disabled={busy} onPress={() => { void load(item.id); }} />)}</View>}
        <View style={s.row}><Button label={showPrices ? '가격 정보 접기' : '가격 근거 보기'} onPress={() => setShowPrices(!showPrices)} />
          {!source.listingStatus && <Button label="판매 준비" onPress={() => { void trackUsedEvent('recommendation_acted'); onPrepareSale(source.id); }} disabled={busy} />}</View>
        {showPrices && <Prices date={data.date} prices={source.prices} />}
      </> : <>
        <Text style={s.body}>{plan?.saleCompleted ? '계획에 담은 내 용품을 판매했어요.' : plan ? '계획에 담은 내 용품의 상태가 바뀌었어요.' : '보관함에서 사용하지 않는 용품을 선택하면 예상 판매 금액을 비교할 수 있어요.'}</Text>
        <Button label="내 육아용품 보기" onPress={() => onOpenOwned(plan?.ownedId)} />
      </>}
    </View>
    <View style={s.arrow}><Ionicons name="arrow-down" size={17} color={colors.primary} /></View>
    <View style={s.card}><Text style={s.stage}>{plan ? '내 교체 계획 · 구매 후보' : '구매 후보'}</Text>
      {candidate ? <>
        <View style={s.productRow}>{candidate.photo && <Image source={{ uri: usedImageUrl(candidate.photo) }} style={s.photo} alt="" />}
          <View style={s.grow}><Text style={s.itemTitle}>{candidate.title}</Text>
            <Text style={s.hint}>{USED_CATEGORY_LABELS[candidate.category]}</Text>
            <Text style={s.cash}>판매 희망가 {formatWon(candidate.price)}</Text></View></View>
        <Text style={s.body}>{candidate.reason_code === 'manufacturer_age' ? '제조사 권장 월령이 등록한 아이 월령과 맞아요.' :
          candidate.reason_code === 'preferred_category' ? '선택한 관심 분류에 올라온 매물이에요.' : '내 보관함에 없는 분류의 매물이에요.'}</Text>
        {candidate.source_url && <Button label="제조사 월령 기준 보기" onPress={() => { void Linking.openURL(candidate.source_url!).catch(() => setError('제조사 자료를 열지 못했어요.')); }} />}
        <View style={s.row}><Button label="매물 보기" onPress={openCandidate} />
          {!plan && data.candidates.length > 1 && <Button label="다른 매물" disabled={busy} onPress={() => {
            const next = (data.candidates.findIndex(c => c.id === candidate.id) + 1) % data.candidates.length;
            setChoice(data.candidates[next].id);
          }} />}
          {!plan && <Button label="추천 숨기기" disabled={busy} onPress={() => { void save({ action: 'hide', item: candidate.id }); }} />}</View>
      </> : <Text style={s.body}>{plan?.purchaseCompleted ? '계획에 담은 매물을 구매했어요.' : plan ? '이 매물은 현재 구매 후보 조건에 맞지 않아요. 계획을 닫으면 다른 매물을 볼 수 있어요.' : '현재 추천 조건에 맞는 판매 중 매물이 없어요.'}</Text>}
    </View>
    <View style={s.budget}><Text style={s.label}>{difference != null && difference < 0 ? '교체 후 예상 잔액' : '예상 추가 지출액'}</Text>
      <Text style={s.amount}>{difference == null ? '계산할 자료가 부족해요' : formatWon(Math.abs(difference))}</Text>
      <Text style={s.hint}>구매 후보의 희망가에서 내 용품의 실거래가 중앙값을 빼요. 거래 방식과 배송이 정해지기 전이라 수수료·배송비는 제외해요.</Text>
    </View>
    {plan ? <Button label="교체 계획 닫기" disabled={busy} onPress={() => { void save({ action: 'end_plan', plan: plan.id }); }} />
      : source && candidate && <Button label="교체 계획 시작" primary disabled={busy} onPress={() => { void save({ action: 'plan', owned: source.id, item: candidate.id }); }} />}
    <Filters settings={data.settings} busy={busy} save={change => { void save(change); }} />
    <View style={s.card}>
      <Text style={s.label}>사용 여부 확인 알림</Text>
      <Text style={s.hint}>보관함에서 알림을 켠 용품을 이 화면에서 일주일에 한 번까지 확인해요. 사용 중인 용품은 최소 30일 뒤에 다시 물어봐요.</Text>
      <Button label={data.settings.reminders ? '확인 알림 끄기' : '확인 알림 받기'} selected={data.settings.reminders} disabled={busy}
        onPress={() => { void save({ action: 'reminders', enabled: !data.settings.reminders }); }} />
      {prompt && <><Text style={s.itemTitle}>{prompt.title}, 최근 사용하고 있나요?</Text>
        <View style={s.row}>{([['in_use','사용 중'],['not_in_use','사용하지 않음'],['snooze','일주일 뒤에']] as const).map(([action,label]) =>
          <Button key={action} label={label} disabled={busy} onPress={() => { void save({ action, owned: prompt.id }); }} />)}</View></>}
    </View>
    <View style={s.card}>
      <Text style={s.label}>{Number(data.date.slice(5,7))}월 내 중고 활동</Text>
      <Text style={s.hint}>이달 1일 ~ {data.date} · 한국 시간 기준으로 현재 남아 있는 내 기록을 집계해요.</Text>
      <View style={s.row}>{([['보관함 등록',month.owned],['판매 완료',month.sold],['구매 완료',month.bought],['교체 계획 시작',month.plans]] as const).map(([label,value]) =>
        <View key={label} style={s.stat}><Text style={s.hint}>{label}</Text><Text style={s.itemTitle}>{value}건</Text></View>)}</View>
    </View>
  </View>;
}

export function UsedInsights({ onLogin, onOpenOwned, onPrepareSale }: Props) {
  const { session, isLoading } = useAuth();
  if (isLoading) return <ActivityIndicator accessibilityLabel="로그인 상태 확인 중" color={colors.primary} />;
  if (!session) return <View style={s.page}><Text accessibilityRole="header" style={s.title}>MOMPIK Switch</Text>
    <Text style={s.body}>로그인하면 내 보관함과 현재 판매 중인 매물을 비교해 교체 계획을 세울 수 있어요.</Text>
    <Button primary label="로그인하기" onPress={onLogin} /></View>;
  return <InsightsForMember key={session.user.id} onOpenOwned={onOpenOwned} onPrepareSale={onPrepareSale} />;
}

const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 32, gap: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontWeight: '800', fontSize: 23 },
  itemTitle: { color: colors.text, fontWeight: '700', fontSize: 17 },
  body: { color: colors.text, fontSize: 14, lineHeight: 21 },
  label: { color: colors.text, fontSize: 16, fontWeight: '700' },
  hint: { color: '#74665F', fontSize: 13, lineHeight: 19 },
  stage: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: colors.primarySoft, color: '#983A45', fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 15, padding: 14, gap: 9 },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 80, height: 80, borderRadius: 10, backgroundColor: colors.background },
  grow: { flex: 1, gap: 4, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cash: { fontWeight: '700', color: '#A53845', fontSize: 16 },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: colors.border, minHeight: 44, paddingHorizontal: 12, backgroundColor: colors.surface },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  accent: { color: '#973843' }, primary: { backgroundColor: colors.primary, borderColor: colors.primary }, white: { color: '#fff' }, dim: { opacity: 0.6 },
  budget: { padding: 14, backgroundColor: colors.primarySoft, borderRadius: 13, gap: 6 },
  amount: { fontSize: 20, color: '#9F3440', fontWeight: '800' },
  arrow: { alignItems: 'center', marginVertical: -6 },
  prices: { borderRadius: 9, backgroundColor: colors.background, padding: 12, gap: 9 },
  lines: { gap: 2 }, stat: { minWidth: '45%', gap: 2, paddingVertical: 4 },
  input: { borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, minHeight: 44, borderRadius: 8, color: colors.text },
  error: { color: '#A32B39', fontSize: 14 },
});

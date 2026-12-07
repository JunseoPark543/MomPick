import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { getOwnedSummary, getOwnedThumbnail, listOwnedItems, type OwnedFilter, type OwnedItem } from '@/lib/ownedItems';
import { USED_CATEGORY_LABELS } from '@/lib/used';
import { buildOwnedListingDraft, type UsedListingDraft } from '@/lib/usedListingDraft';
import { InventoryAction, itemStatus, s, useInventoryAction } from './OwnedInventoryControls';
import { OwnedItemDetails } from './OwnedItemDetails';
import { OwnedItemEditor } from './OwnedItemEditor';

type Props = {
  selectedId?: string | null;
  onSelect: (id: string | null) => void;
  onAddPhoto: () => void;
  onSell: (draft: UsedListingDraft) => void;
  onOpenListing: (id: string) => void;
};
const filters: { value: OwnedFilter; label: string }[] = [
  { value: 'all', label: '전체' }, { value: 'in_use', label: '사용 중' }, { value: 'not_in_use', label: '정리 후보' },
  { value: 'listed', label: '판매 중' }, { value: 'sold', label: '판매 완료' }, { value: 'check', label: '확인 필요' },
];
const pageSize = 12;

export function OwnedInventory(props: Props) {
  const { session, isLoading } = useAuth();
  if (isLoading) return <View style={s.page}><ActivityIndicator color={colors.primary} /></View>;
  if (!session) return <View style={s.page}>
    <Text accessibilityRole="header" style={s.heading}>내 육아용품</Text>
    <Text style={s.note}>로그인하면 우리 집 육아용품을 비공개로 보관하고 관리할 수 있어요.</Text>
    <InventoryAction primary label="로그인" onPress={() => router.push('/login')} />
  </View>;
  return <InventoryAccount key={session.user.id} {...props} />;
}

function InventoryAccount({ selectedId, onSelect, ...actions }: Props) {
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<OwnedFilter>('all');
  if (selectedId) return <OwnedItemDetails key={selectedId} id={selectedId} onBack={() => onSelect(null)} {...actions} />;
  if (adding) return <OwnedItemEditor onCancel={() => setAdding(false)} onSaved={id => { setAdding(false); onSelect(id); }} />;
  return <InventoryList key={filter} {...actions} onSelect={onSelect} filter={filter} onFilter={setFilter} onCreate={() => setAdding(true)} />;
}

function InventoryList({ onSelect, onSell, onOpenListing, onCreate, onAddPhoto, filter, onFilter }:
  Omit<Props, 'selectedId'> & { filter: OwnedFilter; onFilter: (filter: OwnedFilter) => void; onCreate: () => void }) {
  const [items, setItems] = useState<OwnedItem[]>([]);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof getOwnedSummary>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [more, setMore] = useState(false);
  const request = useRef(0);
  const pageOffset = useRef(0);
  const { active, run, busy, error } = useInventoryAction();
  const reload = useCallback(() => {
    const version = ++request.current;
    setLoading(true);
    setLoadFailed(false);
    Promise.all([listOwnedItems(0, pageSize + 1, filter), getOwnedSummary()]).then(([rows, totals]) => {
      if (version !== request.current) return;
      setItems(rows.slice(0, pageSize));
      setMore(rows.length > pageSize);
      pageOffset.current = Math.min(rows.length, pageSize);
      setSummary(totals);
    }).catch(() => { if (version === request.current) setLoadFailed(true); })
      .finally(() => { if (version === request.current) setLoading(false); });
  }, [filter]);
  useFocusEffect(useCallback(() => {
    reload();
    return () => { request.current++; };
  }, [reload]));

  function nextPage() {
    void run(async () => {
      const rows = await listOwnedItems(pageOffset.current, pageSize + 1, filter);
      if (!active.current) return;
      pageOffset.current += Math.min(rows.length, pageSize);
      setItems(previous => [...new Map([...previous, ...rows.slice(0, pageSize)].map(row => [row.id, row])).values()]);
      setMore(rows.length > pageSize);
    }, '다음 목록을 불러오지 못했어요. 다시 시도해 주세요.');
  }

  return <View style={s.page}>
    {summary && <View style={local.summary}>
      <View style={local.stats}>
        <Pressable accessibilityRole="button" onPress={() => onFilter('all')} style={local.stat}>
          <Ionicons name="cube-outline" color={colors.primary} size={24} />
          <View><Text style={s.note}>보유 용품</Text><Text style={s.heading}>{summary.ownedCount}개</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onFilter('check')} style={local.stat}>
          <Ionicons name="alert-circle-outline" color={colors.primary} size={24} />
          <View><Text style={s.note}>사용 여부 확인</Text><Text style={s.heading}>{summary.checkCount}개</Text></View>
        </Pressable>
      </View>
      <Text style={s.note}>{summary.purchaseCount ? `구매 총액  ${summary.purchaseTotal.toLocaleString('ko-KR')}원 · 금액 입력 ${summary.purchaseCount}개` : '구매 금액을 입력한 용품이 없어요.'}</Text>
      <Text style={s.note}>{summary.recoveryCount && summary.recoveryTotal !== null
        ? `예상 회수액  ${summary.recoveryTotal.toLocaleString('ko-KR')}원 · 시세 확인 ${summary.recoveryCount}개 (수수료·배송비 별도)`
        : '예상 회수액 · 시세 정보 부족'}</Text>
    </View>}
    <View style={s.buttons}>
      <InventoryAction primary label="사진으로 등록" icon="camera-outline" onPress={onAddPhoto} />
      <InventoryAction label="직접 등록" icon="create-outline" onPress={onCreate} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={local.filters}>
      {filters.map(({ value, label }) => <Pressable key={value} accessibilityRole="button" aria-pressed={value === filter} onPress={() => onFilter(value)}
        style={[s.option, filter === value && s.selected]}><Text style={[s.actionLabel, value === filter && s.selectedLabel]}>{label}</Text></Pressable>)}
    </ScrollView>
    {loading ? <ActivityIndicator color={colors.primary} /> : loadFailed ? <>
      <Text accessibilityRole="alert" style={s.error}>보관함을 불러올 수 없어요.</Text>
      <InventoryAction label="다시 불러오기" onPress={reload} /></> : <>
      {!items.length && <View style={s.card}><Text style={s.subhead}>
        {filter === 'all' ? '사진 한 장으로 첫 육아용품을 등록해 보세요.' : '이 상태의 용품이 없어요.'}</Text></View>}
      {items.map(item => <View style={s.card} key={item.id}>
        <View style={local.row}>
          <OwnedThumbnail item={item} />
          <View style={local.info}>
            <Text style={s.subhead}>{item.title}</Text>
            <Text style={local.status}>{itemStatus(item)}</Text>
            <Text style={s.note}>{USED_CATEGORY_LABELS[item.category]}{item.purchased_on ? ' · ' + purchaseAge(item.purchased_on) : ''}</Text>
          </View>
        </View>
        <View style={s.buttons}>
          <InventoryAction label="상품 관리" onPress={() => onSelect(item.id)} />
          {item.listing_id ? <InventoryAction primary label="판매글 보기" onPress={() => onOpenListing(item.listing_id!)} />
            : !item.listing_status && <InventoryAction primary label="판매 등록" disabled={busy} onPress={() => void run(async () => {
              const draft = await buildOwnedListingDraft(item);
              if (active.current) onSell(draft);
            }, '판매 등록을 열지 못했어요. 상품 관리에서 현재 판매 상태를 확인해 주세요.')} />}
        </View>
      </View>)}
      {more && <InventoryAction label="더 보기" onPress={nextPage} disabled={busy} />}
    </>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

function purchaseAge(date: string) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(date)) / 86400000));
  return days ? `구매 후 ${days.toLocaleString('ko-KR')}일` : '오늘 구매';
}

function OwnedThumbnail({ item }: { item: OwnedItem }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => getOwnedThumbnail(item.id).then(value => { if (live) setUri(value); }).catch(() => undefined);
    const node: unknown = target.current;
    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === 'function' && typeof Element !== 'undefined' && node instanceof Element) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); void load(); }
      }, { rootMargin: '150px' });
      observer.observe(node);
    } else { void load(); }
    return () => { live = false; observer?.disconnect(); };
  }, [item.id, item.updated_at]);
  return <View ref={target} style={local.thumb}>
    {uri ? <Image source={{ uri }} alt={item.title} style={StyleSheet.absoluteFill} /> : <Ionicons name="cube-outline" size={27} color={colors.textMuted} />}
  </View>;
}

const local = StyleSheet.create({
  summary: { borderRadius: 16, padding: 14, gap: 9, backgroundColor: '#FFF2F3' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 7 },
  filters: { gap: 6 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, borderRadius: 10, overflow: 'hidden' },
  info: { flex: 1, gap: 3 },
  status: { alignSelf: 'flex-start', fontSize: 12, color: '#844451', backgroundColor: colors.primarySoft, paddingVertical: 3, paddingHorizontal: 7, borderRadius: 7 },
});

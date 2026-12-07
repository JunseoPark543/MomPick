import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { confirm } from '@/lib/confirm';
import { deleteOwnedItem, getOwnedItem, getOwnedPhoto, reviewOwnedItem, type OwnedItem } from '@/lib/ownedItems';
import { USED_CATEGORY_LABELS } from '@/lib/used';
import { buildOwnedListingDraft, type UsedListingDraft } from '@/lib/usedListingDraft';
import { InventoryAction, itemStatus, s, usageLabels, useInventoryAction } from './OwnedInventoryControls';
import { OwnedItemEditor } from './OwnedItemEditor';
import { OwnedPriceSummary } from './UsedInsights';

export function OwnedItemDetails({ id, onBack, onSell, onOpenListing }: {
  id: string; onBack: () => void; onSell: (draft: UsedListingDraft) => void; onOpenListing: (id: string) => void;
}) {
  const [data, setData] = useState<{ item: OwnedItem; photo: string | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const [edit, setEdit] = useState(false);
  const { run, active, busy, error } = useInventoryAction();
  const reload = useCallback(() => {
    const version = ++request.current;
    setData(null);
    setFailed(false);
    Promise.all([getOwnedItem(id), getOwnedPhoto(id)]).then(([item, photo]) => {
      if (version === request.current) setData({ item, photo });
    }).catch(() => { if (version === request.current) setFailed(true); });
  }, [id]);
  useFocusEffect(useCallback(() => {
    reload();
    return () => { request.current++; };
  }, [reload]));

  if (!data) return <View style={s.page}>
    <InventoryAction label="내 육아용품 목록" onPress={onBack} />
    {failed ? <><Text accessibilityRole="alert" style={s.error}>상품을 불러올 수 없어요. 삭제되었거나 연결이 끊겼을 수 있어요.</Text>
      <InventoryAction label="다시 불러오기" onPress={reload} /></> : <ActivityIndicator color={colors.primary} />}
  </View>;
  const { item, photo } = data;
  if (edit) return <OwnedItemEditor item={item} currentPhoto={photo} onCancel={() => setEdit(false)} onSaved={() => {
    setEdit(false); reload();
  }} />;

  function review(answer: 'in_use' | 'not_in_use' | 'later') {
    void run(async () => {
      await reviewOwnedItem(id, answer);
      if (active.current) reload();
    }, '사용 여부를 저장하지 못했어요. 다시 시도해 주세요.');
  }

  function remove() {
    void run(async () => {
      if (!await confirm('보관함에서 삭제할까요?', '이 용품의 보관함 기록과 비공개 사진이 삭제돼요.', '삭제')) return;
      if (!active.current) return;
      await deleteOwnedItem(id);
      if (active.current) onBack();
    }, '삭제하지 못했어요. 판매 상태와 인터넷 연결을 확인해 주세요.');
  }

  return <View style={s.page}>
    <View style={s.buttons}><InventoryAction label="내 육아용품 목록" icon="chevron-back" onPress={onBack} /></View>
    {photo && <Image source={{ uri: photo }} resizeMode="contain" alt={item.title} style={s.photo} />}
    <Text style={s.note}>{USED_CATEGORY_LABELS[item.category]} · {itemStatus(item)}</Text>
    <Text accessibilityRole="header" style={s.heading}>{item.title}</Text>
    {(item.brand || item.model) && <Text style={s.note}>{[item.brand, item.model].filter(Boolean).join(' · ')}</Text>}
    <View style={s.card}>
      <Text style={s.subhead}>내 구매 정보</Text>
      <Text style={s.note}>구매일  {item.purchased_on ?? '미입력'}</Text>
      <Text style={s.note}>구매 금액  {item.purchase_price == null ? '미입력' : item.purchase_price.toLocaleString('ko-KR') + '원'}</Text>
      <Text style={s.note}>사용 여부  {usageLabels[item.usage_status]}</Text>
      <Text style={s.note}>앱 내 사용 확인 알림  {item.notifications_enabled ? '켜짐' : '꺼짐'}</Text>
      <InventoryAction label="용품 정보 수정" onPress={() => setEdit(true)} disabled={busy} />
    </View>
    {!item.listing_status && <View style={s.card}>
      <Text style={s.subhead}>최근 사용하고 있나요?</Text>
      <View style={s.buttons}>
        <InventoryAction label="사용 중" onPress={() => review('in_use')} disabled={busy} />
        <InventoryAction label="사용하지 않음" onPress={() => review('not_in_use')} disabled={busy} />
        <InventoryAction label="나중에" onPress={() => review('later')} disabled={busy} />
      </View>
      {item.snoozed_until && new Date(item.snoozed_until) > new Date() && <Text style={s.note}>
        {new Date(item.snoozed_until).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}까지 사용 여부 확인을 미뤘어요.</Text>}
    </View>}
    <OwnedPriceSummary ownedId={id} />
    {item.listing_id ? <InventoryAction primary label="기존 판매글 보기" onPress={() => onOpenListing(item.listing_id!)} />
      : !item.listing_status && <InventoryAction primary label="판매 등록" disabled={busy} onPress={() => void run(async () => {
        const draft = await buildOwnedListingDraft(item);
        if (active.current) onSell(draft);
      }, '판매 초안을 열 수 없어요. 현재 판매 상태를 확인하고 다시 시도해 주세요.')} />}
    {(!item.listing_status || item.listing_status === 'sold') && <InventoryAction label="보관함에서 삭제" onPress={remove} disabled={busy} />}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

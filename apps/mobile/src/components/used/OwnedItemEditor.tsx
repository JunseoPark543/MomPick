import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import AppTextInput from '@/components/AppTextInput';
import CheckRow from '@/components/CheckRow';
import { createOwnedItem, newOwnedItemId, updateOwnedItem, type OwnedItem } from '@/lib/ownedItems';
import { USED_CATEGORIES, USED_CATEGORY_LABELS, type UsedCategory } from '@/lib/used';
import { trackRegistrationTime } from '@/lib/usedEvents';
import { InventoryAction, s, usageLabels, useInventoryAction } from './OwnedInventoryControls';

type Props = { item?: OwnedItem; currentPhoto?: string | null; onCancel: () => void; onSaved: (id: string) => void };

function validPurchaseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && value <= today;
}

export function OwnedItemEditor({ item, currentPhoto, onCancel, onSaved }: Props) {
  const [startedAt] = useState(Date.now);
  const [title, setTitle] = useState(item?.title ?? '');
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [model, setModel] = useState(item?.model ?? '');
  const [category, setCategory] = useState<UsedCategory | null>(item?.category ?? null);
  const [date, setDate] = useState(item?.purchased_on ?? '');
  const [price, setPrice] = useState(item?.purchase_price?.toString() ?? '');
  const [usage, setUsage] = useState<OwnedItem['usage_status']>(item?.usage_status ?? 'unknown');
  const [notifications, setNotifications] = useState(item?.notifications_enabled ?? false);
  const [changedPhoto, setChangedPhoto] = useState<string | null | undefined>(undefined);
  const photo = changedPhoto === undefined ? currentPhoto : changedPhoto;
  const requestId = useRef<string | null>(null);
  const { run, active, busy, error, setError } = useInventoryAction();

  useEffect(() => () => {
    if (changedPhoto?.startsWith('blob:')) URL.revokeObjectURL(changedPhoto);
  }, [changedPhoto]);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!active.current || (asset.fileSize ?? asset.file?.size ?? 0) > 24 * 1024 * 1024) {
      if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
      if (active.current) setError('24MB 이하의 제품 사진을 골라 주세요.');
      return;
    }
    setChangedPhoto(asset.uri);
  }

  function save() {
    if (!title.trim() || !category) return setError('상품명과 카테고리를 입력해 주세요.');
    if (date && !validPurchaseDate(date)) return setError('구매일은 오늘까지의 실제 날짜를 연-월-일로 입력해 주세요.');
    if (price && (!/^\d+$/.test(price) || Number(price) > 100000000)) return setError('구매 금액은 0원부터 1억원까지 숫자로 입력해 주세요.');
    const fields = { title: title.trim(), brand: brand.trim() || null, model: model.trim() || null, category,
      purchased_on: date || null, purchase_price: price ? Number(price) : null,
      usage_status: usage, notifications_enabled: notifications };
    void run(async () => {
      let id;
      if (item) {
        await updateOwnedItem(item.id, fields, changedPhoto);
        id = item.id;
      } else {
        requestId.current ??= newOwnedItemId();
        id = await createOwnedItem(fields, changedPhoto, requestId.current);
        void trackRegistrationTime('owned', startedAt);
      }
      if (active.current) onSaved(id);
    }, '저장하지 못했어요. 연결과 입력 내용을 확인하고 다시 시도해 주세요.');
  }

  return <View style={s.page}>
    <Text accessibilityRole="header" style={s.heading}>{item ? '용품 정보 수정' : '내 육아용품 직접 등록'}</Text>
    <Text style={s.note}>보관함에 저장한 정보는 나만 볼 수 있어요.</Text>
    {photo && <Image source={{ uri: photo }} alt="보관할 육아용품 사진" resizeMode="contain" style={s.photo} />}
    <View style={s.buttons}>
      <InventoryAction label={photo ? '사진 바꾸기' : '사진 추가 (선택)'} icon="camera-outline" disabled={busy}
        onPress={() => void run(pickPhoto, '사진을 열 수 없어요. 다른 사진을 선택해 주세요.')} />
      {!!photo && <InventoryAction label="사진 빼기" disabled={busy} onPress={() => setChangedPhoto(null)} />}
    </View>
    <AppTextInput label="상품명" accessibilityLabel="상품명" value={title} onChangeText={setTitle} maxLength={60} />
    <Text style={s.subhead}>카테고리</Text>
    <View style={s.buttons}>{USED_CATEGORIES.map(value =>
      <Pressable key={value} accessibilityRole="button" aria-pressed={category === value} onPress={() => setCategory(value)} style={[s.option, category === value && s.selected]}>
        <Text style={[s.actionLabel, category === value && s.selectedLabel]}>{USED_CATEGORY_LABELS[value]}</Text>
      </Pressable>)}</View>
    <AppTextInput label="브랜드 (선택)" accessibilityLabel="브랜드" value={brand} onChangeText={setBrand} maxLength={80} />
    <AppTextInput label="모델명 (선택)" accessibilityLabel="모델명" value={model} onChangeText={setModel} maxLength={80} />
    <AppTextInput label="구매일 (선택)" accessibilityLabel="구매일" placeholder="예: 2026-01-15" value={date} onChangeText={setDate} maxLength={10} />
    <AppTextInput label="구매 금액 (선택)" accessibilityLabel="구매 금액" placeholder="원" keyboardType="number-pad" value={price} onChangeText={setPrice} maxLength={10} />
    <Text style={s.subhead}>사용 여부</Text>
    <View style={s.buttons}>{(Object.keys(usageLabels) as OwnedItem['usage_status'][]).map(value =>
      <Pressable key={value} accessibilityRole="button" aria-pressed={usage === value} onPress={() => setUsage(value)} style={[s.option, usage === value && s.selected]}>
        <Text style={[s.actionLabel, usage === value && s.selectedLabel]}>{usageLabels[value]}</Text>
      </Pressable>)}</View>
    <CheckRow label="앱에서 사용 여부 확인 알림 받기" checked={notifications} onToggle={() => setNotifications(value => !value)} />
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <InventoryAction primary label={busy ? '처리 중…' : '내 육아용품에 저장'} onPress={save} disabled={busy} />
    <InventoryAction label="취소" onPress={onCancel} disabled={busy} />
  </View>;
}

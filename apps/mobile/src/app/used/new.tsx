import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import AppButton from '@/components/AppButton';
import AppTextInput from '@/components/AppTextInput';
import { needsSafetyReview } from '@/lib/tradeSafety';
import CheckRow from '@/components/CheckRow';
import FormScreen from '@/components/FormScreen';
import SegmentedTabs from '@/components/SegmentedTabs';
import { isUsedInventoryEnabled, isUsedPreparing } from '@/constants/launch';
import { colors, fontSize } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import {
  CONDITION_LABELS,
  CONDITIONS,
  MAX_IMAGES,
  USED_CATEGORIES,
  USED_CATEGORY_LABELS,
  deleteUsedImages,
  uploadUsedImage,
  type UsedCategory,
  type UsedCondition,
} from '@/lib/used';
import { supabase } from '@/lib/supabase';
import { clearUsedListingDraft, readUsedListingDraft, type UsedListingDraft } from '@/lib/usedListingDraft';
import { trackRegistrationTime } from '@/lib/usedEvents';

export default function NewUsedItemScreen() {
  const { session, isLoading } = useAuth();
  const params = useLocalSearchParams<{ draft?: string; owned?: string }>();
  const token = typeof params.draft === 'string' ? params.draft : undefined;
  if (isUsedPreparing) return <Redirect href="/used" />;
  if (isLoading) return <ActivityIndicator color={colors.primary} />;
  if (!session) return <Redirect href="/login" />;
  return (
    <NewUsedItemForm key={`${session.user.id}/${token ?? ''}/${params.owned ?? ''}`} token={token} linked={params.owned === '1'}
      initialDraft={readUsedListingDraft(session?.user.id, token)} />
  );
}

function draftDescription(draft: UsedListingDraft) {
  return [
    `${draft.title} 판매합니다.`,
    draft.brand && `브랜드: ${draft.brand}`,
    draft.model && `모델명: ${draft.model}`,
    draft.appearance,
  ].filter(Boolean).join('\n');
}

function NewUsedItemForm({ token, initialDraft, linked }: { token?: string; initialDraft: UsedListingDraft | null; linked: boolean }) {
  const [startedAt] = useState(() => initialDraft?.startedAt ?? Date.now());
  const { session } = useAuth();
  const [images, setImages] = useState<string[]>(() => initialDraft?.photoUri ? [initialDraft.photoUri] : []);
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [brand, setBrand] = useState(initialDraft?.brand ?? '');
  const [model, setModel] = useState(initialDraft?.model ?? '');
  const [ownedItemId] = useState(initialDraft?.ownedItemId);
  const [category, setCategory] = useState<UsedCategory>(initialDraft?.category ?? 'stroller');
  const { relay } = useLocalSearchParams<{ relay?: string }>();
  const [isFree, setIsFree] = useState(!initialDraft && relay === '1');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState<UsedCondition | ''>(initialDraft ? '' : 'good');
  const [size, setSize] = useState('');
  const [usagePeriod, setUsagePeriod] = useState('');
  const [description, setDescription] = useState(() => initialDraft
    ? (isUsedInventoryEnabled ? [`${initialDraft.title} 판매합니다.`, initialDraft.appearance].filter(Boolean).join('\n') : draftDescription(initialDraft))
    : '');
  const [reviewed, setReviewed] = useState(false);
  const [accidentFree, setAccidentFree] = useState(false);
  const needsReview = needsSafetyReview(category);
  const [errorMessage, setErrorMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [missingDraft] = useState(Boolean(token && !initialDraft));
  const submitting = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  // 화면이 마운트된 뒤 소비하므로 React가 첫 렌더를 반복해도 입력값이 유지된다.
  useEffect(() => {
    if (initialDraft && token) clearUsedListingDraft(token);
  }, [initialDraft, token]);

  async function pickImages() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES - images.length,
      quality: 1,
    });
    if (!result.canceled) {
      setImages((prev) => [...prev, ...result.assets.map((a) => a.uri)].slice(0, MAX_IMAGES));
    }
  }

  async function handleSubmit() {
    if (submitting.current || (linked && (!ownedItemId || !isUsedInventoryEnabled))) return;
    const priceNumber = isFree ? 0 : Number(price.replace(/[^0-9]/g, ''));
    if (images.length === 0) return setErrorMessage('사진을 1장 이상 올려 주세요.');
    if (!title.trim()) return setErrorMessage('제목을 입력해 주세요.');
    if (!isFree && !priceNumber) return setErrorMessage('가격을 입력하거나 나눔을 선택해 주세요.');
    if (!Number.isSafeInteger(priceNumber) || priceNumber > 2147483647) return setErrorMessage('가격은 21억 4748만 3647원까지 입력할 수 있어요.');
    if (!condition) return setErrorMessage('상품 상태를 선택해 주세요.');
    if (needsReview && (!reviewed || !usagePeriod.trim())) return setErrorMessage('사용 기간과 리콜 여부를 확인해 주세요.');
    if (category === 'carseat' && !accidentFree) return setErrorMessage('사고 이력이 있거나 확인할 수 없는 카시트는 등록할 수 없어요.');
    if (!session) return;

    submitting.current = true;
    setSaving(true);
    setErrorMessage('');
    const uploaded: string[] = [];
    let attemptedInsert = false;
    try {
      for (const uri of images) {
        if (!active.current) throw new Error('screen closed');
        uploaded.push(await uploadUsedImage(session.user.id, uri));
      }
      if (!active.current || (await supabase.auth.getSession()).data.session?.user.id !== session.user.id) throw new Error('session changed');
      attemptedInsert = true;
      const { data, error } = await supabase
        .from('used_items')
        .insert({
          title: title.trim(),
          category,
          price: priceNumber,
          condition,
          size: size.trim() || null,
          usage_period: usagePeriod.trim() || null,
          description: description.trim(),
          safe_pay_available: false,
          recall_reviewed: needsReview && reviewed,
          accident_free: category === 'carseat' && accidentFree,
          image_paths: uploaded,
          ...(isUsedInventoryEnabled ? { listing_brand: brand.trim() || null, listing_model: model.trim() || null } : {}),
          ...(ownedItemId ? { owned_item_id: ownedItemId } : {}),
        })
        .select('id')
        .single();
      if (error || !data) throw error ?? new Error('insert failed');
      void trackRegistrationTime('listing', startedAt);
      if (active.current) router.replace({ pathname: '/used/[id]', params: { id: data.id } });
    } catch (err) {
      // 응답만 끊긴 경우 이미 게시된 글의 사진을 삭제하지 않는다.
      const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      if (!attemptedInsert || /^[0-9A-Z]{5}$/.test(code)) await deleteUsedImages(uploaded).catch(() => undefined);
      if (active.current) {
        setErrorMessage(code === 'P0022' ? '신고 검토로 거래 이용이 일시 제한됐어요.' : code === '23505' && ownedItemId ? '이미 판매글이 있어요. 내 육아용품에서 판매글을 확인해 주세요.' : '등록을 확인할 수 없어요. 내 거래 내역을 확인한 뒤 다시 시도해 주세요.');
        setSaving(false);
        submitting.current = false;
      }
    }
  }

  if (linked && (!ownedItemId || !isUsedInventoryEnabled)) {
    return <FormScreen><Text style={styles.label}>판매 초안을 다시 열어 주세요</Text>
      <Text style={styles.hint}>내 육아용품에서 상품을 선택해 판매 등록을 다시 시작해 주세요.</Text>
      <AppButton title="내 육아용품 보기" onPress={() => router.replace({ pathname: '/used', params: { section: 'owned' } })} />
    </FormScreen>;
  }
  return (
    <FormScreen>
      {relay === '1' && isFree && <Text style={styles.hint}>졸업 용품을 다음 가족에게 무료로 나눠요. 사용 기간과 낡은 부분을 자세히 알려 주세요.</Text>}
      {ownedItemId && <Text style={styles.hint}>선택한 사진과 아래 내용이 판매글에 공개돼요. 구매일·구매 금액·사용 여부는 내 보관함에만 남아요.</Text>}
      {missingDraft && <Text style={styles.hint}>초안을 불러올 수 없어요. 아래에서 판매글을 직접 작성해 주세요.</Text>}
      <Text style={styles.hint}>물건만 보이는 사진을 골라 주세요. 얼굴, 택배 송장, 주소와 연락처가 보이면 사진을 바꿔 주세요.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
        {images.length < MAX_IMAGES ? (
          <Pressable accessibilityRole="button" onPress={pickImages} style={styles.addPhoto}>
            <Ionicons name="camera-outline" size={28} color={colors.textMuted} />
            <Text style={styles.photoCount}>
              {images.length}/{MAX_IMAGES}
            </Text>
          </Pressable>
        ) : null}
        {images.map((uri, i) => (
          <View key={uri}>
            <Image source={{ uri }} alt={`선택한 상품 사진 ${i + 1}`} style={styles.photo} />
            {i === 0 ? <Text style={styles.coverLabel}>대표 사진</Text> : null}
            <Pressable
              accessibilityLabel="사진 빼기"
              onPress={() => setImages((prev) => prev.filter((u) => u !== uri))}
              style={styles.removePhoto}
              hitSlop={8}>
              <Ionicons name="close-circle" size={24} color={colors.text} />
            </Pressable>
          </View>
        ))}
      </ScrollView>

      <AppTextInput label="제목" value={title} onChangeText={setTitle} placeholder="예: 절충형 유모차 팝니다" maxLength={60} />
      {isUsedInventoryEnabled && <>
        <AppTextInput label="공개할 브랜드 (선택)" accessibilityLabel="공개할 브랜드" value={brand} onChangeText={setBrand} maxLength={80} />
        <AppTextInput label="공개할 모델명 (선택)" accessibilityLabel="공개할 모델명" value={model} onChangeText={setModel} maxLength={80} />
      </>}

      <View style={styles.section}>
        <Text style={styles.label}>카테고리</Text>
        <View style={styles.bleed}>
          <SegmentedTabs<UsedCategory>
            value={category}
            onChange={(value) => { setCategory(value); setReviewed(false); setAccidentFree(false); }}
            options={USED_CATEGORIES.map((c) => ({ value: c, label: USED_CATEGORY_LABELS[c] }))}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>가격</Text>
        {isFree ? null : (
          <TextInput
            value={price}
            onChangeText={setPrice}
            placeholder="₩ 가격을 입력해 주세요"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            style={styles.input}
          />
        )}
        <CheckRow label="나눔할게요 (무료)" checked={isFree} onToggle={() => setIsFree((v) => !v)} />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>상태</Text>
        <View style={styles.bleed}>
          <SegmentedTabs<UsedCondition | ''>
            value={condition}
            onChange={setCondition}
            options={CONDITIONS.map((c) => ({ value: c, label: CONDITION_LABELS[c] }))}
          />
        </View>
      </View>

      <View style={styles.twoCols}>
        <View style={styles.col}>
          <AppTextInput label="사이즈 (선택)" value={size} onChangeText={setSize} placeholder="예: 80, 신생아용" maxLength={30} />
        </View>
        <View style={styles.col}>
          <AppTextInput
            label={needsReview ? "사용 기간 (필수)" : "사용 기간 (선택)"}
            value={usagePeriod}
            onChangeText={setUsagePeriod}
            placeholder="예: 6개월"
            maxLength={30}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>자세한 설명</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={'구매 시기, 하자 여부, 거래 희망 장소 등을 적어 주세요.\n아이 얼굴이 나온 사진은 올리지 말아 주세요.'}
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={2000}
          textAlignVertical="top"
          style={[styles.input, styles.description]}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>거래 방식</Text>
        <Text style={styles.hint}>수수료 없는 직거래만 가능해요. 사람이 많은 공공장소에서 물건을 확인한 뒤 거래해 주세요.</Text>
        {needsReview && (
          <>
            <Text style={styles.label}>등록 전 확인</Text>
            <Text style={styles.hint}>제품 모델과 제조사 안내를 확인해 주세요. 리콜 대상이거나 이력을 모르면 등록하지 마세요.</Text>
            <CheckRow label="리콜 대상이 아님을 확인했어요" checked={reviewed} onToggle={() => setReviewed((v) => !v)} />
            {category === 'carseat' && <CheckRow label="사고 이력이 없는 카시트예요" checked={accidentFree} onToggle={() => setAccidentFree((v) => !v)} />}
          </>
        )}
      </View>

      {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
      {!!ownedItemId && !!errorMessage && <AppButton variant="text" title="내 육아용품에서 상품 확인" onPress={() => {
        router.replace({ pathname: '/used', params: { section: 'owned', ownedId: ownedItemId } });
      }} />}

      <AppButton title={saving ? '올리는 중…' : isUsedInventoryEnabled ? '판매글 공개하기' : '등록하기'} onPress={handleSubmit} loading={saving} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  photos: {
    gap: 10,
    paddingVertical: 4,
  },
  addPhoto: {
    width: 80,
    height: 80,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  photoCount: {
    fontSize: 13,
    color: colors.textMuted,
  },
  photo: {
    width: 80,
    height: 80,
    borderRadius: 12,
  },
  coverLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    textAlign: 'center',
    fontSize: 11,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    paddingVertical: 2,
  },
  removePhoto: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: fontSize.body,
    fontWeight: '600',
    color: colors.text,
  },
  hint: {
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
  bleed: {
    marginHorizontal: -24,
    paddingHorizontal: 8,
  },
  input: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: fontSize.body,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  description: {
    minHeight: 160,
    paddingTop: 14,
    lineHeight: 26,
  },
  twoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  col: {
    flex: 1,
  },
  error: {
    fontSize: fontSize.body,
    color: colors.error,
  },
});

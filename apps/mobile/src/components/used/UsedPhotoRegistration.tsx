import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isUsedPhotoAnalysisEnabled } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { createOwnedItem, newOwnedItemId } from '@/lib/ownedItems';
import { useRequireLogin } from '@/lib/requireLogin';
import { supabase } from '@/lib/supabase';
import { USED_CATEGORIES, USED_CATEGORY_LABELS } from '@/lib/used';
import { trackRegistrationTime, trackUsedEvent } from '@/lib/usedEvents';
import type { UsedListingDraft } from '@/lib/usedListingDraft';
import { analyzeProductPhoto, prepareProductPhoto, type ProductFields } from '@/lib/usedPhotoAnalysis';

const steps = ['사진 등록', 'AI 분석', '정보 확인'];
const textFields = [
  { key: 'title', label: '상품명', placeholder: '상품 이름을 입력해 주세요', maxLength: 60 },
  { key: 'brand', label: '브랜드', placeholder: '선택 입력', maxLength: 80 },
  { key: 'model', label: '모델명', placeholder: '선택 입력', maxLength: 80 },
] as const;
const emptyFields: ProductFields = { title: '', brand: '', model: '', category: null };

type Props = { onBack: () => void; onManual: () => void; onDraft: (draft: UsedListingDraft) => void; onSaveOwned?: (id: string) => void };

export default function UsedPhotoRegistration(props: Props) {
  const { session, isLoading } = useAuth();
  if (isLoading) return <ActivityIndicator accessibilityLabel="로그인 상태 확인 중" color={colors.primary} />;
  if (!session) return <Redirect href="/login" />;
  return <PhotoForm key={session.user.id} {...props} />;
}

function PhotoForm({ onBack, onManual, onDraft, onSaveOwned }: Props) {
  const requireLogin = useRequireLogin();
  const [photo, setPhoto] = useState<string | null>(null);
  const [jpeg, setJpeg] = useState('');
  const [review, setReview] = useState<ProductFields | null>(null);
  const [busy, setBusy] = useState<'analyze' | 'manual' | 'save' | 'listing' | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const pickerVersion = useRef(0);
  const saveId = useRef<string | null>(null);
  const originalAnalysis = useRef<ProductFields | null>(null);
  const editsRecorded = useRef(false);
  const [startedAt] = useState(Date.now);
  const stage = review ? (onSaveOwned && !isUsedPhotoAnalysisEnabled ? 1 : 2) : busy === 'analyze' ? 1 : 0;

  useEffect(() => () => {
    if (photo?.startsWith('blob:')) URL.revokeObjectURL(photo);
  }, [photo]);

  const stopRequest = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    setBusy(null);
  }, []);

  useFocusEffect(useCallback(() => () => {
    pickerVersion.current++;
    stopRequest();
  }, [stopRequest]));

  function choosePhoto(uri: string | null) {
    stopRequest();
    saveId.current = null;
    originalAnalysis.current = null;
    editsRecorded.current = false;
    setPhoto(uri);
    setJpeg('');
    setReview(null);
    setError('');
  }

  async function pickPhoto() {
    const version = ++pickerVersion.current;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (result.canceled) return;
      const asset = result.assets[0];
      const tooLarge = (isUsedPhotoAnalysisEnabled || onSaveOwned) && (asset.fileSize ?? asset.file?.size ?? 0) > 24 * 1024 * 1024;
      if (pickerVersion.current !== version || tooLarge) {
        if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
        if (pickerVersion.current === version) setError('24MB 이하의 제품 사진을 골라 주세요.');
        return;
      }
      choosePhoto(asset.uri);
    } catch {
      if (pickerVersion.current === version) setError('사진을 열 수 없어요. 다른 사진을 골라 주세요.');
    }
  }

  async function startReview(mode: 'manual' | 'analyze') {
    if (!photo || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(mode);
    setError('');
    try {
      let base64 = jpeg;
      if (!base64) {
        try {
          base64 = await prepareProductPhoto(photo);
        } catch {
          throw new Error('사진을 변환할 수 없어요. 다른 JPG 또는 PNG 사진을 골라 주세요.');
        }
        if (controller.signal.aborted) return;
        setJpeg(base64);
      }
      const fields = mode === 'analyze' ? await analyzeProductPhoto(base64, controller.signal) : emptyFields;
      if (!controller.signal.aborted) {
        originalAnalysis.current = mode === 'analyze' ? fields : null;
        editsRecorded.current = false;
        setReview(fields);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '사진을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(null);
      }
    }
  }

  async function finishReview(destination: 'owned' | 'listing') {
    if (pending.current) return;
    const title = review?.title.trim();
    if (!title || !review?.category || !jpeg) {
      setError('상품명과 카테고리를 확인해 주세요.');
      return;
    }
    setError('');
    const initial = originalAnalysis.current;
    if (initial && !editsRecorded.current && (['title', 'category', 'brand', 'model', 'appearance'] as const)
      .some(key => (review[key] ?? '').trim() !== (initial[key] ?? '').trim())) {
      editsRecorded.current = true;
      void trackUsedEvent('ai_result_edited');
    }
    const draft = { title, category: review.category, brand: review.brand.trim(), model: review.model.trim(),
      startedAt, appearance: review.appearance?.trim(), photoUri: 'data:image/jpeg;base64,' + jpeg };
    if (destination === 'listing') {
      pending.current = new AbortController();
      setBusy('listing');
      try {
        onDraft(draft);
      } catch {
        stopRequest();
        setError('판매 초안을 열 수 없어요. 다시 시도해 주세요.');
      }
      return;
    }
    if (!onSaveOwned) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy('save');
    try {
      saveId.current ??= newOwnedItemId();
      const id = await createOwnedItem({ title, brand: draft.brand, model: draft.model, category: draft.category,
        usage_status: 'unknown', notifications_enabled: false }, draft.photoUri, saveId.current);
      void trackRegistrationTime('owned', startedAt);
      if (!controller.signal.aborted) onSaveOwned(id);
    } catch {
      if (!controller.signal.aborted) setError('내 육아용품에 저장하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(null);
      }
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.headingRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="이전 화면으로" onPress={onBack} style={styles.back}>
          <Ionicons name="chevron-back" size={23} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.heading}>{onSaveOwned && !isUsedPhotoAnalysisEnabled ? '사진으로 용품 등록' : 'AI 사진 등록'}</Text>
      </View>

      <View style={styles.steps}>
        {(onSaveOwned && !isUsedPhotoAnalysisEnabled ? ['사진 등록', '직접 입력'] : steps).map((step, index) => (
          <View key={step} style={styles.step}>
            {index > 0 && <View style={styles.stepConnector} />}
            <View style={[styles.stepNumber, index <= stage && styles.activeStep]}>
              {index < stage || (index === 0 && photo)
                ? <Ionicons name="checkmark" size={13} color={colors.surface} />
                : <Text style={[styles.digit, index === stage && styles.activeDigit]}>{index + 1}</Text>}
            </View>
            <Text style={[styles.stepName, index === stage && styles.activeStepName]}>{step}</Text>
          </View>
        ))}
      </View>

      {photo ? (
        <View style={styles.preview}>
          <Image source={{ uri: photo }} accessible accessibilityLabel="선택한 육아용품 사진" alt="선택한 육아용품 사진" resizeMode="contain" style={StyleSheet.absoluteFill} />
          <Pressable accessibilityRole="button" disabled={busy === 'save' || busy === 'listing'} accessibilityLabel="선택한 사진 제거" onPress={() => { pickerVersion.current++; choosePhoto(null); }} style={styles.remove}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy === 'save' || busy === 'listing'} accessibilityLabel="다른 사진 선택" onPress={pickPhoto} style={styles.replace}>
            <Ionicons name="images-outline" size={17} color={colors.text} />
            <Text style={styles.replaceText}>다른 사진 선택</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="육아용품 사진 선택" onPress={pickPhoto} style={({ pressed }) => [styles.picker, pressed && styles.pressed]}>
          <View style={styles.camera}>
            <Ionicons name="camera-outline" size={32} color={colors.primary} />
          </View>
          <Text style={styles.pickerTitle}>육아용품 사진 선택</Text>
          <Text style={styles.hint}>제품이 잘 보이는 사진 한 장을 골라 주세요.</Text>
        </Pressable>
      )}

      <View style={styles.panel}>
        <View style={styles.panelHeading}>
          <Ionicons name="sparkles" size={18} color={colors.primary} />
          <Text accessibilityRole="header" style={styles.panelTitle}>{review ? '상품 정보 확인' : isUsedPhotoAnalysisEnabled ? 'AI 사진 분석' : onSaveOwned ? '상품 정보 입력' : 'AI 분석 결과'}</Text>
          {!isUsedPhotoAnalysisEnabled && !onSaveOwned && <Text style={styles.badge}>준비 중</Text>}
        </View>
        <View style={styles.panelBody}>
          {review ? (
            <>
              <Text style={styles.notice}>상품명과 카테고리를 확인해 주세요. 브랜드와 모델명은 알고 있을 때 입력해 주세요.</Text>
              {textFields.map(({ key, label, placeholder, maxLength }) => (
                <View key={key} style={styles.editRow}>
                  <Text style={styles.editLabel}>{label}</Text>
                  <TextInput accessibilityLabel={label} value={review[key]} onChangeText={value => setReview({ ...review, [key]: value })}
                    placeholder={placeholder} placeholderTextColor={colors.textMuted} maxLength={maxLength} style={styles.editInput} />
                </View>
              ))}
              <View style={styles.editRow}>
                <Text style={styles.editLabel}>사진에 보이는 특징 (판매글에만 사용)</Text>
                <TextInput accessibilityLabel="사진에 보이는 특징" value={review.appearance ?? ''} onChangeText={appearance => setReview({ ...review, appearance })}
                  placeholder="예: 노란색 별 모양 장식" placeholderTextColor={colors.textMuted} maxLength={300} multiline style={styles.editInput} />
              </View>
              <Text style={styles.editLabel}>카테고리</Text>
              <View style={styles.categories}>
                {USED_CATEGORIES.map(category => (
                  <Pressable key={category} accessibilityRole="button" aria-pressed={review.category === category}
                    onPress={() => setReview({ ...review, category })} style={[styles.category, review.category === category && styles.chosenCategory]}>
                    <Text style={styles.categoryLabel}>{USED_CATEGORY_LABELS[category]}</Text>
                  </Pressable>
                ))}
              </View>
              {onSaveOwned && review.brand.trim() && review.model.trim() && review.category ?
                <ModelReference key={JSON.stringify([review.brand,review.model,review.category])}
                  brand={review.brand.trim()} model={review.model.trim()} category={review.category} /> : null}
            </>
          ) : isUsedPhotoAnalysisEnabled ? (
            <Text style={styles.notice}>분석을 누르면 제품 사진을 Google Gemini에 보내 상품명과 카테고리를 제안받아요. 아이 얼굴이나 개인정보가 보이지 않는 사진을 골라 주세요.</Text>
          ) : onSaveOwned ? (
            <Text style={styles.notice}>제품 사진을 고른 뒤 상품명과 카테고리를 직접 입력해 주세요.</Text>
          ) : (
            <>
              <Text style={styles.notice}>지금은 사진 미리보기만 가능해요. 판매글은 직접 작성할 수 있어요.</Text>
              {[...textFields.map(field => field.label), '카테고리'].map(label => (
                <View key={label} style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>{label}</Text>
                  <Text style={styles.fieldValue}>—</Text>
                </View>
              ))}
            </>
          )}
        </View>
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {review ? (
        <>
          {onSaveOwned && <>
            <Text style={styles.notice}>내 육아용품에 등록하면 나만 볼 수 있어요. 구매 정보와 사용 여부는 저장한 뒤 추가할 수 있어요.</Text>
            <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void requireLogin(() => void finishReview('owned'))} style={styles.secondary}>
              <Text style={styles.replaceText}>{busy === 'save' ? '보관함에 저장 중…' : '내 육아용품에 등록'}</Text>
            </Pressable>
          </>}
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void requireLogin(() => void finishReview('listing'))} style={styles.manual}>
            <Text style={styles.manualText}>{onSaveOwned ? '지금 판매 등록' : '확인하고 판매글 작성'}</Text>
          </Pressable>
        </>
      ) : (isUsedPhotoAnalysisEnabled || onSaveOwned) && photo ? (
        <>
          {isUsedPhotoAnalysisEnabled && <Pressable accessibilityRole="button" accessibilityLabel="사진 분석하기" disabled={!!busy}
            onPress={() => void requireLogin(() => void startReview('analyze'))} style={[styles.manual, busy && styles.pending]}>
            {busy ? <ActivityIndicator color={colors.surface} /> : <Ionicons name="sparkles" size={19} color={colors.surface} />}
            <Text style={styles.manualText}>{busy === 'analyze' ? '사진 분석 중…' : busy === 'manual' ? '사진 준비 중…' : '사진 분석하기'}</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void requireLogin(() => void startReview('manual'))} style={styles.secondary}>
            <Text style={styles.replaceText}>이 사진으로 직접 입력</Text>
          </Pressable>
        </>
      ) : null}
      {((!isUsedPhotoAnalysisEnabled && !onSaveOwned) || !photo || (!!error && !jpeg)) && (
        <Pressable accessibilityRole="button" accessibilityLabel="직접 판매글 작성" onPress={onManual}
          style={({ pressed }) => [styles.manual, pressed && styles.pressed]}>
          <Ionicons name="create-outline" size={19} color={colors.surface} />
          <Text style={styles.manualText}>직접 판매글 작성</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function ModelReference({ brand, model, category }: { brand: string; model: string; category: string }) {
  const [result, setResult] = useState<{ url?: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  async function lookup() {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('find_used_model_reference', { p_brand: brand, p_model: model, p_category: category });
      if (error) throw error;
      if (live.current) setResult(typeof data === 'string' && data.startsWith('https://')
        ? { url: data, message: '같은 브랜드·모델의 제조사 자료 보기' } : { message: '등록된 제조사 자료가 없어요. 제품 라벨을 확인해 주세요.' });
    } catch {
      if (live.current) setResult({ message: '제조사 자료를 찾지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
    } finally { if (live.current) setBusy(false); }
  }
  return <View style={styles.editRow}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void lookup(); }} style={styles.category}>
      <Text style={styles.categoryLabel}>{busy ? '찾는 중…' : '입력한 모델의 제조사 자료 찾기'}</Text>
    </Pressable>
    {result?.url ? <Text accessibilityRole="link" onPress={() => { void Linking.openURL(result.url!); }}
      style={styles.categoryLabel}>{result.message}</Text> : result && <Text style={styles.hint}>{result.message}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, gap: 16 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 21, lineHeight: 28, fontWeight: '800', color: colors.text },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  stepConnector: { width: 13, height: 1, backgroundColor: colors.border, marginRight: 3 },
  stepNumber: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  activeStep: { backgroundColor: colors.primary, borderColor: colors.primary },
  digit: { fontSize: 11, lineHeight: 14, color: colors.textMuted, fontWeight: '700' },
  activeDigit: { color: colors.surface },
  stepName: { fontSize: 13, color: colors.textMuted },
  activeStepName: { fontWeight: '700', color: '#A73D49' },
  picker: { minHeight: 188, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#E6AFB3', backgroundColor: '#FFF8F8', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
  camera: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  pickerTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  hint: { fontSize: 13, textAlign: 'center', lineHeight: 20, color: '#776D68' },
  preview: { width: '100%', aspectRatio: 1.6, maxHeight: 340, overflow: 'hidden', backgroundColor: colors.background, borderRadius: 16 },
  remove: { position: 'absolute', top: 7, right: 7, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  replace: { position: 'absolute', bottom: 8, right: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface, flexDirection: 'row', gap: 5, alignItems: 'center' },
  replaceText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  error: { color: colors.error, fontSize: 14 },
  panel: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  panelHeading: { paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#FFF3F4' },
  panelTitle: { color: colors.text, fontWeight: '700', fontSize: 16, flex: 1 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, color: '#8A414A', backgroundColor: '#FBE2E5', fontSize: 12, fontWeight: '600' },
  panelBody: { paddingHorizontal: 14, paddingTop: 11, paddingBottom: 6 },
  notice: { color: '#776D68', fontSize: 13, lineHeight: 20, paddingBottom: 6 },
  fieldRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  fieldLabel: { color: colors.text, fontSize: 14, fontWeight: '600', flex: 1 },
  fieldValue: { color: colors.textMuted, fontSize: 15 },
  manual: { minHeight: 48, paddingHorizontal: 14, borderRadius: 11, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  manualText: { color: colors.surface, fontSize: 16, fontWeight: '700' },
  editRow: { marginBottom: 11, gap: 4 },
  editLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  editInput: { minHeight: 44, paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1, borderColor: colors.border, borderRadius: 8, color: colors.text, fontSize: 16 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 7 },
  category: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  chosenCategory: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  categoryLabel: { color: colors.text, fontSize: 14 },
  pending: { opacity: 0.75 },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  pressed: { opacity: 0.8 },
});

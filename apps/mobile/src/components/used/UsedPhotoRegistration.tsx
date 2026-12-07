import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { isUsedPhotoAnalysisEnabled } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useRequireLogin } from '@/lib/requireLogin';
import { USED_CATEGORIES, USED_CATEGORY_LABELS } from '@/lib/used';
import type { UsedListingDraft } from '@/lib/usedListingDraft';
import { analyzeProductPhoto, prepareProductPhoto, type ProductFields } from '@/lib/usedPhotoAnalysis';

const steps = ['사진 등록', 'AI 분석', '정보 확인'];
const textFields = [
  { key: 'title', label: '상품명', placeholder: '상품 이름을 입력해 주세요', maxLength: 60 },
  { key: 'brand', label: '브랜드', placeholder: '선택 입력', maxLength: 80 },
  { key: 'model', label: '모델명', placeholder: '선택 입력', maxLength: 80 },
] as const;
const emptyFields: ProductFields = { title: '', brand: '', model: '', category: null };

type Props = { onBack: () => void; onManual: () => void; onDraft: (draft: UsedListingDraft) => void };

export default function UsedPhotoRegistration(props: Props) {
  const { session } = useAuth();
  return <PhotoForm key={session?.user.id ?? 'guest'} {...props} />;
}

function PhotoForm({ onBack, onManual, onDraft }: Props) {
  const requireLogin = useRequireLogin();
  const [photo, setPhoto] = useState<string | null>(null);
  const [jpeg, setJpeg] = useState('');
  const [review, setReview] = useState<ProductFields | null>(null);
  const [busy, setBusy] = useState<'analyze' | 'manual' | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const pickerVersion = useRef(0);
  const stage = review ? 2 : busy === 'analyze' ? 1 : 0;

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
      const tooLarge = isUsedPhotoAnalysisEnabled && (asset.fileSize ?? asset.file?.size ?? 0) > 24 * 1024 * 1024;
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
      if (!controller.signal.aborted) setReview(fields);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '사진을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(null);
      }
    }
  }

  function continueToListing() {
    const title = review?.title.trim();
    if (!title || !review?.category || !jpeg) {
      setError('상품명과 카테고리를 확인해 주세요.');
      return;
    }
    setError('');
    onDraft({ title, category: review.category, brand: review.brand.trim(), model: review.model.trim(), photoUri: 'data:image/jpeg;base64,' + jpeg });
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.headingRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="이전 화면으로" onPress={onBack} style={styles.back}>
          <Ionicons name="chevron-back" size={23} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.heading}>AI 사진 등록</Text>
      </View>

      <View style={styles.steps}>
        {steps.map((step, index) => (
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
          <Pressable accessibilityRole="button" accessibilityLabel="선택한 사진 제거" onPress={() => { pickerVersion.current++; choosePhoto(null); }} style={styles.remove}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="다른 사진 선택" onPress={pickPhoto} style={styles.replace}>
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
          <Text accessibilityRole="header" style={styles.panelTitle}>{isUsedPhotoAnalysisEnabled ? (review ? '상품 정보 확인' : 'AI 사진 분석') : 'AI 분석 결과'}</Text>
          {!isUsedPhotoAnalysisEnabled && <Text style={styles.badge}>준비 중</Text>}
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
              <Text style={styles.editLabel}>카테고리</Text>
              <View style={styles.categories}>
                {USED_CATEGORIES.map(category => (
                  <Pressable key={category} accessibilityRole="button" aria-pressed={review.category === category}
                    onPress={() => setReview({ ...review, category })} style={[styles.category, review.category === category && styles.chosenCategory]}>
                    <Text style={styles.categoryLabel}>{USED_CATEGORY_LABELS[category]}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : isUsedPhotoAnalysisEnabled ? (
            <Text style={styles.notice}>분석을 누르면 제품 사진을 Google Gemini에 보내 상품명과 카테고리를 제안받아요. 아이 얼굴이나 개인정보가 보이지 않는 사진을 골라 주세요.</Text>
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
        <Pressable accessibilityRole="button" accessibilityLabel="확인하고 판매글 작성" onPress={continueToListing} style={styles.manual}>
          <Text style={styles.manualText}>확인하고 판매글 작성</Text>
        </Pressable>
      ) : isUsedPhotoAnalysisEnabled && photo ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="사진 분석하기" disabled={!!busy}
            onPress={() => void requireLogin(() => void startReview('analyze'))} style={[styles.manual, busy && styles.pending]}>
            {busy ? <ActivityIndicator color={colors.surface} /> : <Ionicons name="sparkles" size={19} color={colors.surface} />}
            <Text style={styles.manualText}>{busy === 'analyze' ? '사진 분석 중…' : busy === 'manual' ? '사진 준비 중…' : '사진 분석하기'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void requireLogin(() => void startReview('manual'))} style={styles.secondary}>
            <Text style={styles.replaceText}>이 사진으로 직접 입력</Text>
          </Pressable>
        </>
      ) : null}
      {(!isUsedPhotoAnalysisEnabled || !photo || (!!error && !jpeg)) && (
        <Pressable accessibilityRole="button" accessibilityLabel="직접 판매글 작성" onPress={onManual}
          style={({ pressed }) => [styles.manual, pressed && styles.pressed]}>
          <Ionicons name="create-outline" size={19} color={colors.surface} />
          <Text style={styles.manualText}>직접 판매글 작성</Text>
        </Pressable>
      )}
    </ScrollView>
  );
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

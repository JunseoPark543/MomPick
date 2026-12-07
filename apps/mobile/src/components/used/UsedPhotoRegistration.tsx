import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

const steps = ['사진 등록', 'AI 분석', '정보 확인'];
const productFields = ['상품명', '브랜드', '모델명', '카테고리'];

type Props = { onBack: () => void; onManual: () => void };

export default function UsedPhotoRegistration({ onBack, onManual }: Props) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => {
    if (photo?.startsWith('blob:')) URL.revokeObjectURL(photo);
  }, [photo]);

  async function pickPhoto() {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setPhoto(result.assets[0].uri);
    } catch {
      setError('사진을 열 수 없어요. 다른 사진을 골라 주세요.');
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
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
            <View style={[styles.stepNumber, index === 0 && styles.activeStep]}>
              {index === 0 && photo
                ? <Ionicons name="checkmark" size={13} color={colors.surface} />
                : <Text style={[styles.digit, index === 0 && styles.activeDigit]}>{index + 1}</Text>}
            </View>
            <Text style={[styles.stepName, index === 0 && styles.activeStepName]}>{step}</Text>
          </View>
        ))}
      </View>

      {photo ? (
        <View style={styles.preview}>
          <Image source={{ uri: photo }} accessible accessibilityLabel="선택한 육아용품 사진" alt="선택한 육아용품 사진" resizeMode="contain" style={StyleSheet.absoluteFill} />
          <Pressable accessibilityRole="button" accessibilityLabel="선택한 사진 제거" onPress={() => setPhoto(null)} style={styles.remove}>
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
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.panel}>
        <View style={styles.panelHeading}>
          <Ionicons name="sparkles" size={18} color={colors.primary} />
          <Text accessibilityRole="header" style={styles.panelTitle}>AI 분석 결과</Text>
          <Text style={styles.badge}>준비 중</Text>
        </View>
        <View style={styles.panelBody}>
          <Text style={styles.notice}>지금은 사진 미리보기만 가능해요. 판매글은 직접 작성할 수 있어요.</Text>
          {productFields.map(label => (
            <View key={label} style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>{label}</Text>
              <Text style={styles.fieldValue}>—</Text>
            </View>
          ))}
        </View>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="직접 판매글 작성" onPress={onManual} style={({ pressed }) => [styles.manual, pressed && styles.pressed]}>
        <Ionicons name="create-outline" size={19} color={colors.surface} />
        <Text style={styles.manualText}>직접 판매글 작성</Text>
      </Pressable>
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
  pressed: { opacity: 0.8 },
});

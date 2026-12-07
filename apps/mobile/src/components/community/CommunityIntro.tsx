import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { CATEGORIES, CATEGORY_LABELS, type Category } from '@/lib/posts';

const chipIcons = {
  question: 'help-circle-outline',
  info: 'bulb-outline',
  daily: 'sunny-outline',
  recommend: 'thumbs-up-outline',
} as const;

type IntroProps = {
  category: Category | null;
  onCategory: (value: Category | null) => void;
  title: string;
};

export function CommunityIntro({ category, onCategory, title }: IntroProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {[null, ...CATEGORIES].map((value) => {
          const selected = category === value;
          return (
            <Pressable
              key={value ?? 'all'}
              accessibilityRole="button"
              aria-pressed={selected}
              onPress={() => onCategory(value)}
              style={[styles.chip, selected && styles.chipActive]}>
              <Ionicons name={value ? chipIcons[value] : 'options-outline'} size={16} color={selected ? styles.accent.color : colors.textMuted} />
              <Text style={[styles.chipText, selected && styles.accent]}>{value ? CATEGORY_LABELS[value] : '주제 전체'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.guide}>
        <Pressable
          accessibilityRole="button"
          aria-expanded={guideOpen}
          onPress={() => setGuideOpen(!guideOpen)}
          style={styles.guideButton}>
          <Text style={styles.guideBadge}>안내</Text>
          <Text style={styles.guideTitle}>동네 게시판 이용 가이드</Text>
          <Ionicons name={guideOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
        </Pressable>
        {guideOpen && (
          <Text style={styles.guideBody}>
            우리 동네에서는 같은 구의 이웃과, 동기 모임에서는 같은 달에 태어난 아이의 보호자와 이야기해요.
            {'\n'}글에는 아이의 실명이나 정확한 주소를 적지 말아 주세요.
          </Text>
        )}
      </View>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      </View>
    </View>
  );
}

export function GradeBanner() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="맘 등급별 혜택 보기"
      onPress={() => router.push('/grades')}
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
      <View style={styles.bannerText}>
        <Text style={styles.bannerTitle}>씨앗 맘부터 숲 맘까지</Text>
        <View style={styles.bannerLink}>
          <Text style={styles.bannerLinkText}>맘 등급별 혜택 보기</Text>
          <Ionicons name="arrow-forward" size={15} color={styles.accent.color} />
        </View>
      </View>
      <View aria-hidden style={styles.ticketArt}>
        <View style={styles.ticketBack} />
        <View style={styles.ticket}>
          <Ionicons name="leaf" color={colors.primary} size={27} />
          <View style={styles.ticketStub} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  accent: { color: '#A33C46' },
  chips: { paddingHorizontal: 18, paddingVertical: 6, gap: 6, alignItems: 'center' },
  chip: {
    minHeight: 34, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center',
    gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 17, backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: '#F2BBC0' },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  guide: { marginHorizontal: 18, borderWidth: 1, borderColor: '#F3D9DC', backgroundColor: '#FFF7F7', borderRadius: 9 },
  guideButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  guideBadge: { color: '#923740', backgroundColor: '#FADBE0', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  guideTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  guideBody: { paddingHorizontal: 14, paddingBottom: 14, lineHeight: 22, fontSize: 14, color: colors.text },
  intro: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 2 },
  title: { fontSize: 18, fontWeight: '800', lineHeight: 24, color: colors.text },
  banner: {
    marginVertical: 6, paddingVertical: 10, paddingHorizontal: 18, minHeight: 74,
    flexDirection: 'row', alignItems: 'center', gap: 10, overflow: 'hidden', backgroundColor: colors.primarySoft,
  },
  pressed: { opacity: 0.8 },
  bannerText: { flex: 1, gap: 6 },
  bannerTitle: { fontSize: 19, lineHeight: 25, fontWeight: '800', color: colors.text },
  bannerLink: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  bannerLinkText: { fontSize: 14, color: '#A33C46', fontWeight: '600' },
  ticketArt: { width: 80, height: 54, justifyContent: 'center', alignItems: 'center' },
  ticketBack: {
    position: 'absolute', width: 64, height: 41, borderRadius: 7, backgroundColor: '#F2B6BB',
    transform: [{ rotate: '10deg' }, { translateX: 5 }],
  },
  ticket: {
    width: 66, height: 42, borderRadius: 7, backgroundColor: colors.surface, borderColor: '#ECC6C9', borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, transform: [{ rotate: '-10deg' }],
  },
  ticketStub: { height: 27, borderLeftWidth: 1, borderColor: '#ECC6C9', borderStyle: 'dashed' },
});

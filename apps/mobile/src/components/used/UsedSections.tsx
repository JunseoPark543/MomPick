import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  section: 'owned' | 'recommend' | 'trades';
  onOpenChats: () => void;
  onAddItem: () => void;
  showExamples: boolean;
};

const usageFilters = ['전체', '사용 중', '정리 후보', '판매 중'] as const;
type UsageFilter = typeof usageFilters[number];

const sampleItems = [
  {
    name: '아기 플레이짐', usage: '사용 중', category: '놀이 매트',
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro resolves bundled image files at build time.
    photo: require('../../../assets/images/used-play-gym.webp'),
  },
  {
    name: '원목 액티비티 큐브', usage: '정리 후보', category: '원목 완구',
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro resolves bundled image files at build time.
    photo: require('../../../assets/images/used-activity-cube.webp'),
  },
] as const;

function SampleNote({ children }: { children: string }) {
  return (
    <View style={styles.sampleNote}>
      <Text style={styles.sampleBadge}>화면 예시</Text>
      <Text style={styles.sampleNoteText}>{children}</Text>
    </View>
  );
}

function OwnedItems({ onAddItem, showExamples }: Pick<Props, 'onAddItem' | 'showExamples'>) {
  const [filter, setFilter] = useState<UsageFilter>('전체');
  const visibleSamples = sampleItems.filter(item => filter === '전체' || filter === item.usage);
  const reviewCount = sampleItems.filter(item => item.usage === '정리 후보').length;

  return (
    <View style={styles.content}>
      {showExamples && <SampleNote>예시 용품으로 보관함을 둘러보세요.</SampleNote>}
      <View style={styles.summary}>
        <View style={styles.stat}>
          <Ionicons name="cube-outline" size={21} color={colors.primary} />
          <View style={styles.statText}>
            <Text style={styles.statLabel}>보유 용품</Text>
            <Text accessibilityLabel={showExamples ? undefined : '집계 준비 중'} style={styles.statValue}>{showExamples ? `${sampleItems.length}개` : '—'}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Ionicons name="alert-circle-outline" size={22} color={colors.primary} />
          <View style={styles.statText}>
            <Text style={styles.statLabel}>정리 후보</Text>
            <Text accessibilityLabel={showExamples ? undefined : '집계 준비 중'} style={styles.statValue}>{showExamples ? `${reviewCount}개` : '—'}</Text>
          </View>
        </View>
      </View>

      <View style={styles.filters}>
        {usageFilters.map(label => (
          <Pressable
            key={label} accessibilityRole="button" aria-pressed={label === filter}
            onPress={() => setFilter(label)} style={styles.filterTarget}>
            <View style={[styles.filter, label === filter && styles.filterSelected]}>
              <Text style={[styles.filterLabel, label === filter && styles.filterSelectedLabel]}>{label}</Text>
            </View>
          </Pressable>
        ))}
      </View>

      {showExamples ? (
        <View style={styles.sampleList}>
          {visibleSamples.map(item => (
            <View key={item.name} style={styles.step}>
              <Image alt="" source={item.photo} resizeMode="cover" style={styles.sampleImage} />
              <View style={styles.stepCopy}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <View style={[styles.status, item.usage === '사용 중' ? styles.inUse : styles.toReview]}>
                  <Text style={[styles.statusLabel, item.usage === '사용 중' ? styles.inUseLabel : styles.toReviewLabel]}>{item.usage}</Text>
                </View>
                <Text style={styles.body}>{item.category}</Text>
              </View>
            </View>
          ))}
          {visibleSamples.length === 0 && <View style={styles.emptyCard}><Text style={styles.body}>{filter}인 예시 용품이 없어요.</Text></View>}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons name="file-tray-outline" size={30} color={colors.primary} />
          </View>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {filter === '전체' ? '내 육아용품 보관함' : `${filter} 용품`}
          </Text>
          <Text style={styles.emptyBody}>개인 보관함은 준비 중이에요.</Text>
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="사진 등록 화면 보기" onPress={onAddItem} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
        <Ionicons name="camera-outline" size={18} color={accentText} />
        <Text style={styles.textButtonLabel}>사진 등록 화면 보기</Text>
      </Pressable>
    </View>
  );
}

function Recommendations({ showExamples }: Pick<Props, 'showExamples'>) {
  return (
    <View style={styles.content}>
      {showExamples && <SampleNote>두 가지 예시 용품을 비교한 화면이에요.</SampleNote>}
      <View style={styles.intro}>
        <View style={styles.titleRow}>
          <Ionicons name="sparkles" size={23} color={colors.primary} />
          <Text accessibilityRole="header" style={styles.title}>MOMPIK Switch</Text>
        </View>
        <Text style={styles.body}>지금 쓰는 육아용품과 다음 단계에 필요한 용품을 한눈에 비교해요.</Text>
      </View>

      <View style={styles.switchSteps}>
        <View style={styles.step}>
          {showExamples
            ? <Image alt="" source={sampleItems[0].photo} resizeMode="cover" style={styles.sampleImage} />
            : <View style={styles.stepIcon}><Ionicons name="cube-outline" size={28} color={accentText} /></View>}
          <View style={styles.stepCopy}>
            <Text style={styles.stageLabel}>지금 사용하는 용품</Text>
            <Text style={styles.cardTitle}>{showExamples ? sampleItems[0].name : '내 육아용품'}</Text>
            <Text style={styles.body}>{showExamples ? '예상 판매 금액 미정' : '보관함 연결 준비 중'}</Text>
          </View>
        </View>
        <View style={styles.arrow}><Ionicons name="arrow-down" size={18} color={colors.surface} /></View>
        <View style={styles.step}>
          {showExamples
            ? <Image alt="" source={sampleItems[1].photo} resizeMode="cover" style={styles.sampleImage} />
            : <View style={[styles.stepIcon, styles.nextIcon]}><Ionicons name="sparkles-outline" size={28} color={accentText} /></View>}
          <View style={styles.stepCopy}>
            <Text style={styles.stageLabel}>다음 단계 추천 용품</Text>
            <Text style={styles.cardTitle}>{showExamples ? sampleItems[1].name : '맞춤 추천'}</Text>
            <Text style={styles.body}>{showExamples ? '구매 금액 미정' : '추천 기능 준비 중'}</Text>
          </View>
        </View>
      </View>
      <View style={styles.budget}>
        <View style={styles.budgetLabel}>
          <Ionicons name="wallet-outline" size={20} color={accentText} />
          <Text style={styles.budgetTitle}>예상 추가 지출액</Text>
        </View>
        <Text style={styles.budgetValue}>가격 정보 준비 중</Text>
      </View>
    </View>
  );
}

export function UsedSections({ section, onOpenChats, onAddItem, showExamples }: Props) {
  if (section === 'owned') return <OwnedItems onAddItem={onAddItem} showExamples={showExamples} />;
  if (section === 'recommend') return <Recommendations showExamples={showExamples} />;

  return (
    <View style={styles.content}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>내 거래</Text>
        <Text style={styles.body}>구매자나 판매자와 주고받은 대화를 확인하세요.</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="거래 채팅 보기" onPress={onOpenChats}
        style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
        <View style={styles.stepIcon}><Ionicons name="chatbubbles-outline" size={26} color={accentText} /></View>
        <Text style={[styles.cardTitle, styles.stepCopy]}>거래 채팅 보기</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const accentText = '#A33C46';
const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24, gap: 16 },
  sampleNote: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sampleBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, color: accentText, backgroundColor: colors.primarySoft, fontSize: 12, fontWeight: '700' },
  sampleNoteText: { flex: 1, color: '#766B65', fontSize: 13, lineHeight: 18 },
  sampleList: { gap: 9 },
  sampleImage: { width: 84, height: 84, borderRadius: 9, backgroundColor: colors.background },
  status: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 7, borderRadius: 5 },
  statusLabel: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  inUse: { backgroundColor: '#EAF5E8' },
  inUseLabel: { color: '#3D663D' },
  toReview: { backgroundColor: '#FFF1D8' },
  toReviewLabel: { color: '#78551D' },
  summary: { flexDirection: 'row', alignItems: 'center', paddingVertical: 20, borderRadius: 15, backgroundColor: colors.primarySoft },
  stat: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 8, paddingHorizontal: 6 },
  statText: { flexShrink: 1, gap: 2 },
  statLabel: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: colors.text },
  statValue: { fontSize: 21, fontWeight: '700', color: colors.text },
  divider: { width: 1, height: 38, backgroundColor: '#F0CCD0' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterTarget: { minHeight: 44, justifyContent: 'center' },
  filter: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  filterLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  filterSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  filterSelectedLabel: { color: accentText },
  emptyCard: { alignItems: 'center', paddingHorizontal: 16, paddingVertical: 27, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 14, gap: 8 },
  emptyIcon: { width: 56, height: 56, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  cardTitle: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: colors.text },
  emptyBody: { color: '#766B65', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  textButton: { flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 6, paddingHorizontal: 15, borderRadius: 10, borderWidth: 1, borderColor: '#E7AFB4' },
  textButtonLabel: { fontSize: 14, fontWeight: '700', color: accentText },
  intro: { gap: 7 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 23, lineHeight: 30, fontWeight: '800' },
  body: { color: '#766B65', fontSize: 14, lineHeight: 21 },
  switchSteps: { alignItems: 'stretch' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  stepIcon: { width: 60, height: 60, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  nextIcon: { backgroundColor: colors.background },
  stepCopy: { flex: 1, minWidth: 0, gap: 4 },
  stageLabel: { color: accentText, fontWeight: '700', fontSize: 12, lineHeight: 18 },
  arrow: { width: 28, height: 28, borderRadius: 14, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  budget: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: '#F0B6BC', borderRadius: 11 },
  budgetLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  budgetTitle: { color: accentText, fontSize: 15, fontWeight: '700' },
  budgetValue: { color: accentText, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});

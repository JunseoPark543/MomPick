import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isUsedInventoryEnabled, isUsedPhotoAnalysisEnabled } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { formatWon } from '@/lib/format';
import { timeAgo } from '@/lib/time';
import { CONDITION_LABELS, STATUS_LABELS, USED_CATEGORIES, USED_CATEGORY_LABELS, usedImageUrl, type UsedCategory, type UsedItem } from '@/lib/used';

type Category = 'all' | UsedCategory;
type Props = {
  items: UsedItem[];
  category: Category;
  onCategory: (category: Category) => void;
  region: string;
  onRegion: () => void;
  onPhoto: () => void;
  onManual: () => void;
  onItem: (item: UsedItem) => void;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  loadError: boolean;
};

const categories: Category[] = ['all', ...USED_CATEGORIES];
const accentText = '#A33C46';
const photoLabel = isUsedInventoryEnabled && !isUsedPhotoAnalysisEnabled ? '사진으로 등록' : 'AI 사진 등록';

export default function UsedMarketplace({
  items, category, onCategory, region, onRegion, onPhoto, onManual, onItem,
  loading, refreshing, onRefresh, loadError,
}: Props) {
  return (
    <FlatList
      style={styles.list} contentContainerStyle={styles.listContent} data={items} numColumns={2}
      columnWrapperStyle={styles.gridRow} keyExtractor={item => item.id}
      renderItem={({ item }) => <ListingCard item={item} onPress={() => onItem(item)} />}
      refreshing={refreshing} onRefresh={onRefresh}
      ListHeaderComponent={
        <View>
          <View style={styles.banner}>
            <View style={styles.bannerBody}>
              <View style={styles.bannerCopy}>
                <Text accessibilityRole="header" style={styles.headline}>{'안 쓰는 육아용품,\n사진으로 등록'}</Text>
                <Text style={styles.hint}>{isUsedInventoryEnabled ? '내 보관함에 담거나 판매글을 작성해요.' :
                  isUsedPhotoAnalysisEnabled ? '사진을 보고 상품 정보를 제안해요.' : '사진 등록을 미리 체험해 보세요.'}</Text>
              </View>
              <View aria-hidden style={styles.illustration}>
                <Ionicons name="camera-outline" size={57} color={colors.primary} />
                <View style={styles.sparkles}><Ionicons name="sparkles" size={20} color={colors.primary} /></View>
                <Text style={styles.aiBadge}>AI</Text>
              </View>
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={photoLabel} onPress={onPhoto} style={({ pressed }) => [styles.photoAction, pressed && styles.pressed]}>
                <Ionicons name="camera-outline" size={20} color={colors.surface} />
                <Text style={styles.photoLabel}>{photoLabel}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="직접 등록하기" onPress={onManual} style={({ pressed }) => [styles.manualAction, pressed && styles.pressed]}>
                <Text style={styles.manualLabel}>직접 등록하기</Text>
                <Ionicons name="chevron-forward" size={15} color={accentText} />
              </Pressable>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
            {categories.map(value => (
              <Pressable key={value} accessibilityRole="button" aria-pressed={value === category} onPress={() => onCategory(value)} style={styles.categoryTarget}>
                <View style={[styles.pill, value === category && styles.selectedPill]}>
                  <Text style={[styles.pillLabel, value === category && styles.selectedLabel]}>{value === 'all' ? '전체' : USED_CATEGORY_LABELS[value]}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.tools}>
            <Text style={styles.toolLabel}>최신순</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`지역 필터, 현재 ${region}`} onPress={onRegion} style={styles.region}>
              <Ionicons name="options-outline" size={17} color={colors.text} />
              <Text numberOfLines={1} style={styles.regionLabel}>{region}</Text>
            </Pressable>
          </View>
          {loadError && (
            <View style={styles.error}>
              <Text style={styles.feedback}>매물을 불러오지 못했어요.</Text>
              <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.retry}><Text style={styles.retryLabel}>다시 시도</Text></Pressable>
            </View>
          )}
        </View>
      }
      ListEmptyComponent={loadError ? undefined : loading ? (
        <ActivityIndicator accessibilityLabel="매물 불러오는 중" color={colors.primary} style={styles.empty} />
      ) : (
        <View style={styles.empty}>
          <Ionicons name="bag-handle-outline" size={29} color={colors.textMuted} />
          <Text style={styles.feedback}>표시할 매물이 아직 없어요.</Text>
        </View>
      )}
    />
  );
}

function ListingCard({ item, onPress }: { item: UsedItem; onPress: () => void }) {
  const path = item.image_paths[0];
  const [failedPath, setFailedPath] = useState<string>();
  const price = item.price === 0 ? '나눔' : formatWon(item.price);
  return (
    <View style={styles.cell}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}, ${STATUS_LABELS[item.status]}`}
        onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={styles.imageBox}>
          {path && failedPath !== path ? (
            <Image alt="" resizeMode="cover" source={{ uri: usedImageUrl(path) }} onError={() => setFailedPath(path)}
              style={[styles.image, item.status === 'sold' && styles.sold]} />
          ) : <Ionicons name="image-outline" size={29} color={colors.textMuted} />}
          {item.status !== 'selling' && <Text style={styles.status}>{STATUS_LABELS[item.status]}</Text>}
        </View>
        <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
        <Text numberOfLines={1} style={styles.condition}>{CONDITION_LABELS[item.condition]}</Text>
        <Text style={styles.price}>{price}</Text>
        <View style={styles.meta}>
          <Text numberOfLines={1} style={styles.place}>{item.neighborhood.dong} · {timeAgo(item.created_at)}</Text>
          {item.chat_count > 0 && (
            <View style={styles.count}>
              <Ionicons name="chatbubble-outline" size={13} color={colors.textMuted} />
              <Text style={styles.small}>{item.chat_count}</Text>
            </View>
          )}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.surface },
  listContent: { paddingBottom: 24 },
  banner: { marginHorizontal: 16, marginTop: 16, marginBottom: 10, padding: 14, gap: 12, borderRadius: 16, backgroundColor: colors.primarySoft },
  bannerBody: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'space-between' },
  bannerCopy: { flex: 1, minWidth: 0 },
  headline: { fontSize: 21, lineHeight: 27, fontWeight: '800', color: colors.text },
  hint: { fontSize: 14, lineHeight: 20, color: '#675C56', marginTop: 5 },
  illustration: { width: 78, height: 72, alignItems: 'center', justifyContent: 'center', marginRight: 2 },
  sparkles: { position: 'absolute', right: 0, top: 0 },
  aiBadge: { position: 'absolute', right: 0, bottom: 9, paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.primary, color: colors.surface, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  photoAction: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: colors.primary, borderRadius: 10 },
  photoLabel: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.surface },
  manualAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  manualLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  pressed: { opacity: 0.76 },
  categories: { paddingHorizontal: 16, gap: 7 },
  categoryTarget: { minHeight: 44, justifyContent: 'center' },
  pill: { minWidth: 44, minHeight: 32, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  selectedPill: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pillLabel: { color: colors.text, fontSize: 14 },
  selectedLabel: { fontWeight: '700', color: accentText },
  tools: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginHorizontal: 16, marginBottom: 4 },
  toolLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  region: { minHeight: 44, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  regionLabel: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  gridRow: { paddingHorizontal: 10 },
  cell: { width: '50%', paddingHorizontal: 6, paddingBottom: 18 },
  card: { gap: 3 },
  imageBox: { width: '100%', aspectRatio: 1.17, borderRadius: 12, overflow: 'hidden', backgroundColor: '#F4EDE7', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  image: { width: '100%', height: '100%' },
  sold: { opacity: 0.55 },
  status: { position: 'absolute', top: 7, left: 7, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', color: colors.surface, backgroundColor: '#514741', fontWeight: '700', fontSize: 12 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.text },
  condition: { fontSize: 13, lineHeight: 18, color: '#70655E' },
  price: { marginTop: 1, fontSize: 17, lineHeight: 23, fontWeight: '800', color: colors.text },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'space-between' },
  place: { minWidth: 0, flex: 1, fontSize: 12, color: '#776C65' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  small: { fontSize: 12, color: '#776C65' },
  empty: { alignItems: 'center', paddingVertical: 44, gap: 10 },
  feedback: { fontSize: 15, lineHeight: 21, color: '#70655E', textAlign: 'center' },
  error: { paddingVertical: 18, alignItems: 'center' },
  retry: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  retryLabel: { color: accentText, fontWeight: '700', fontSize: 14 },
});

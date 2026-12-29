import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import KeepWords from '@/components/market/KeepWords';
import KidsCafeRow from '@/components/market/KidsCafeRow';
import { PartnerCafeCard, PartnerCafeTile } from '@/components/market/PartnerCafeCard';
import ProductCard from '@/components/market/ProductCard';
import ProductGrid from '@/components/market/ProductGrid';
import TopBar from '@/components/TopBar';
import { colors } from '@/constants/theme';
import { ageTone, byYoungest, fromBirth, kidsCafes, matchesCafe, openReservation, shortName, type KidsCafe } from '@/lib/kidsCafes';
import { fetchBabyFoods, type Product } from '@/lib/market';
import { fetchPartnerCafes, matchesPartnerCafe, type PartnerCafe } from '@/lib/partnerCafes';
import { useProfile } from '@/lib/profile';

type IconName = ComponentProps<typeof Ionicons>['name'];

const muted = '#6F645E';
const birthCafes = kidsCafes.filter(fromBirth);
const openBirthCafes = () => router.push({ pathname: '/market/kids-cafes', params: { from: 'birth' } });

// 마켓 홈: 검색 / 카테고리 / 배너 / 맘픽 제휴 키즈카페(공개된 곳이 있을 때) / 0세부터 갈 수 있는 키즈카페 / 이유식
export default function MarketScreen() {
  const { profile } = useProfile();
  const neighborhood = profile?.neighborhood ?? null;
  const [query, setQuery] = useState('');
  const [foods, setFoods] = useState<Product[]>([]);
  const [foodState, setFoodState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [partners, setPartners] = useState<PartnerCafe[]>([]);
  const [partnerCovers, setPartnerCovers] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchBabyFoods().then(({ foods: list, failed }) => {
        if (!active) return;
        setFoods(list);
        setFoodState(failed ? 'failed' : 'ready');
      });
      // 제휴 키즈카페는 불러오지 못하면 영역을 숨긴다
      fetchPartnerCafes().then(({ cafes, covers }) => {
        if (!active) return;
        setPartners(cafes);
        setPartnerCovers(covers);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  // 내 구의 지점을 먼저, 그다음 어린 연령부터
  const mine = neighborhood?.sigungu;
  const featured = [...birthCafes].sort((a, b) => Number(b.district === mine) - Number(a.district === mine) || byYoungest(a, b));
  const q = query.trim();

  return (
    <View style={styles.screen}>
      <TopBar>
        {neighborhood ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`동네 변경, 지금 ${neighborhood.sigungu} ${neighborhood.dong}`}
            onPress={() => router.push({ pathname: '/profile/[field]', params: { field: 'neighborhood' } })}
            style={styles.location}>
            <Text style={styles.locationLabel}>
              {neighborhood.sigungu} {neighborhood.dong}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.text} />
          </Pressable>
        ) : (
          <Text style={styles.locationLabel}>마켓</Text>
        )}
      </TopBar>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.search}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="마켓 검색"
            placeholder="키즈카페, 이유식 검색"
            placeholderTextColor={muted}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {q ? (
            <Pressable accessibilityLabel="검색어 지우기" onPress={() => setQuery('')} hitSlop={10}>
              <Ionicons name="close-circle" size={22} color={muted} />
            </Pressable>
          ) : (
            <Ionicons name="search" size={22} color="#C8404B" />
          )}
        </View>

        {q ? (
          <SearchResults query={q} foods={foods} partners={partners} partnerCovers={partnerCovers} />
        ) : (
          <>
            <View style={styles.tiles}>
              <CategoryTile
                title="키즈카페"
                caption={partners.length ? `제휴 ${partners.length} · 서울형 ${kidsCafes.length}곳` : `서울형 ${kidsCafes.length}곳`}
                icon="balloon"
                iconColor={colors.primary}
                background="#FFEDE9"
                onPress={() => router.push('/market/kids-cafes')}
              />
              <CategoryTile
                title="이유식"
                caption="주문 준비 중"
                icon="nutrition"
                iconColor="#E8A23A"
                background="#FFF3DE"
                onPress={() => router.push('/market/babyfood')}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`우리 아이 첫 키즈카페, 0세부터 갈 수 있는 ${birthCafes.length}곳 보기`}
              onPress={openBirthCafes}
              style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
              <View style={styles.bannerText}>
                <Text style={styles.bannerLabel}>서울형 키즈카페</Text>
                <View>
                  <KeepWords text="우리 아이 첫 키즈카페" style={styles.bannerTitle} gap={6} />
                  <Text style={styles.bannerTitle}>0세부터 {birthCafes.length}곳</Text>
                </View>
              </View>
              <View style={styles.balloons} importantForAccessibility="no-hide-descendants">
                <Ionicons name="balloon" size={50} color="#FFFFFF" style={[styles.balloon, { left: 26, top: 0 }]} />
                <Ionicons name="balloon" size={56} color={colors.primary} style={[styles.balloon, { left: 0, top: 18 }]} />
                <Ionicons name="balloon" size={48} color="#F4B740" style={[styles.balloon, { left: 46, top: 28 }]} />
              </View>
            </Pressable>

            {partners.length ? (
              <>
                <SectionHeader title="맘픽 제휴 키즈카페" onMore={() => router.push('/market/partner-cafes')} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
                  {partners.map((c) => (
                    <PartnerCafeTile key={c.id} cafe={c} cover={partnerCovers[c.photos[0]]} />
                  ))}
                </ScrollView>
              </>
            ) : null}

            <SectionHeader title="0세부터 갈 수 있는 키즈카페" onMore={openBirthCafes} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
              {featured.map((c) => (
                <CafeCard key={c.name} cafe={c} />
              ))}
            </ScrollView>

            <View style={styles.divider} />
            <SectionHeader title="이유식" tag="주문 준비 중" onMore={() => router.push('/market/babyfood')} />
            {foodState === 'loading' ? (
              <ActivityIndicator color={colors.primary} style={styles.loading} />
            ) : foods.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
                {foods.map((p) => (
                  <ProductCard key={p.id} product={p} width={140} />
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.empty}>
                {foodState === 'failed' ? '상품을 불러오지 못했어요. 잠시 후 다시 열어 주세요.' : '아직 등록된 이유식이 없어요.'}
              </Text>
            )}

            <View style={styles.divider} />
            <Text style={styles.note}>
              서울형 키즈카페 정보는 서울시 공개 자료를 모은 것이에요. 이용 연령과 예약은 방문 전에 서울시 예약 사이트에서 확인해 주세요.
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

type SearchProps = { query: string; foods: Product[]; partners: PartnerCafe[]; partnerCovers: Record<string, string> };

function SearchResults({ query, foods, partners, partnerCovers }: SearchProps) {
  const partnerHits = partners.filter((c) => matchesPartnerCafe(c, query));
  const cafes = kidsCafes.filter((c) => matchesCafe(c, query)).sort(byYoungest);
  const items = foods.filter((f) => f.name.includes(query));
  if (!partnerHits.length && !cafes.length && !items.length) return <Text style={styles.empty}>검색한 결과가 없어요.</Text>;
  return (
    <>
      {partnerHits.length ? (
        <>
          <Text style={styles.resultTitle}>맘픽 제휴 키즈카페 {partnerHits.length}곳</Text>
          {partnerHits.map((c) => (
            <PartnerCafeCard key={c.id} cafe={c} cover={partnerCovers[c.photos[0]]} />
          ))}
        </>
      ) : null}
      {cafes.length ? (
        <>
          <Text style={styles.resultTitle}>서울형 키즈카페 {cafes.length}곳</Text>
          {cafes.map((c) => (
            <KidsCafeRow key={c.name} cafe={c} />
          ))}
        </>
      ) : null}
      {items.length ? (
        <>
          <Text style={styles.resultTitle}>이유식 {items.length}개</Text>
          <View style={styles.resultGrid}>
            <ProductGrid products={items} />
          </View>
        </>
      ) : null}
    </>
  );
}

type TileProps = {
  title: string;
  caption: string;
  icon: IconName;
  iconColor: string;
  background: string;
  onPress: () => void;
};

function CategoryTile({ title, caption, icon, iconColor, background, onPress }: TileProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${caption}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { backgroundColor: background }, pressed && styles.pressed]}>
      <Text style={styles.tileTitle}>{title}</Text>
      <Text style={styles.tileCaption}>{caption}</Text>
      <Ionicons name={icon} size={44} color={iconColor} style={styles.tileIcon} />
    </Pressable>
  );
}

function SectionHeader({ title, tag, onMore }: { title: string; tag?: string; onMore: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleRow}>
        <KeepWords text={title} style={styles.sectionTitle} />
        {tag ? <Text style={styles.tag}>{tag}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title} 전체보기`} onPress={onMore} style={styles.more}>
        <Text style={styles.moreLabel}>전체보기</Text>
        <Ionicons name="chevron-forward" size={16} color={muted} />
      </Pressable>
    </View>
  );
}

// 사진 대신 이용 연령을 크게 보여주는 키즈카페 카드
function CafeCard({ cafe }: { cafe: KidsCafe }) {
  const tone = ageTone(cafe);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${cafe.title}, ${cafe.minAge}~${cafe.maxAge}세, ${cafe.dong}`}
      accessibilityHint="서울시 예약 목록을 열어요"
      onPress={() => openReservation(cafe)}
      style={({ pressed }) => [styles.cafeCard, pressed && styles.pressed]}>
      <View style={[styles.cafeThumb, { backgroundColor: tone.background }]}>
        <View style={styles.districtChip}>
          <Text style={styles.districtLabel}>{cafe.district}</Text>
        </View>
        <Text style={[styles.cafeAge, { color: tone.text }]}>
          {cafe.minAge}~{cafe.maxAge}
          <Text style={styles.cafeAgeUnit}>세</Text>
        </Text>
      </View>
      <View style={styles.cafeText}>
        <Text style={styles.cafeName} numberOfLines={1}>{shortName(cafe)}</Text>
        <Text style={styles.cafeMeta} numberOfLines={1}>
          {cafe.dong} · 정원 {cafe.capacity}명
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    paddingBottom: 24,
  },
  pressed: {
    opacity: 0.8,
  },
  location: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationLabel: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
  },
  search: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 14,
    paddingLeft: 18,
    paddingRight: 14,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  tiles: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  tile: {
    flex: 1,
    height: 116,
    gap: 2,
    padding: 16,
    borderRadius: 16,
    overflow: 'hidden',
  },
  tileTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 28,
    color: colors.text,
  },
  tileCaption: {
    fontSize: 14,
    lineHeight: 20,
    color: muted,
  },
  tileIcon: {
    position: 'absolute',
    right: 10,
    bottom: 6,
  },
  banner: {
    minHeight: 128,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 24,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.text,
    overflow: 'hidden',
  },
  bannerText: {
    flex: 1,
    gap: 6,
  },
  bannerLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFC9C4',
  },
  bannerTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 28,
    color: '#FFFFFF',
  },
  balloons: {
    width: 94,
    height: 88,
  },
  balloon: {
    position: 'absolute',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 8,
  },
  sectionTitleRow: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
  },
  tag: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F4F1EE',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    color: muted,
  },
  more: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
  },
  moreLabel: {
    fontSize: 14,
    color: muted,
  },
  carousel: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },
  cafeCard: {
    width: 148,
    gap: 8,
  },
  cafeThumb: {
    height: 112,
    justifyContent: 'flex-end',
    padding: 12,
    borderRadius: 14,
  },
  districtChip: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  districtLabel: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    color: '#4A403B',
  },
  cafeAge: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -1,
    lineHeight: 32,
  },
  cafeAgeUnit: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0,
  },
  cafeText: {
    gap: 2,
  },
  cafeName: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    color: colors.text,
  },
  cafeMeta: {
    fontSize: 13,
    lineHeight: 18,
    color: muted,
  },
  divider: {
    height: 8,
    marginBottom: 16,
    backgroundColor: '#F4F1EE',
  },
  loading: {
    marginVertical: 24,
  },
  empty: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    fontSize: 15,
    lineHeight: 22,
    color: muted,
  },
  note: {
    paddingHorizontal: 16,
    fontSize: 13,
    lineHeight: 20,
    color: muted,
  },
  resultTitle: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  resultGrid: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
});

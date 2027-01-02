import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import KeepWords from '@/components/market/KeepWords';
import KidsCafeRow from '@/components/market/KidsCafeRow';
import { PartnerCafeCard, PartnerCafeTile } from '@/components/market/PartnerCafeCard';
import ProductGrid from '@/components/market/ProductGrid';
import TopBar from '@/components/TopBar';
import { colors } from '@/constants/theme';
import { byYoungest, fromBirth, kidsCafes, matchesCafe, openReservation, shortName, type KidsCafe } from '@/lib/kidsCafes';
import { fetchBabyFoods, type Product } from '@/lib/market';
import { fetchPartnerCafes, matchesPartnerCafe, type PartnerCafe } from '@/lib/partnerCafes';
import { useProfile } from '@/lib/profile';

const muted = '#6F645E';
const line = '#EEE8E3';
const birthCafes = kidsCafes.filter(fromBirth);
const openBirthCafes = () => router.push({ pathname: '/market/kids-cafes', params: { from: 'birth' } });
const APPLY_URL = 'https://mompik.com/partners/apply';

// 입점 신청서의 업종과 같은 네 가지 (대표 페이지 /partners/apply 와 이름을 맞춘다)
const CATEGORIES = [
  { key: 'kids', label: '키즈카페·놀이공간', short: '키즈카페', icon: 'balloon', ready: true },
  { key: 'food', label: '이유식·유아 식품', short: '이유식', icon: 'restaurant', ready: true },
  { key: 'goods', label: '유아용품·완구·의류', short: '유아용품', icon: 'shirt', ready: false },
  { key: 'etc', label: '사진관·체험·기타', short: '체험·기타', icon: 'camera', ready: false },
] as const;
type CategoryKey = (typeof CATEGORIES)[number]['key'];
type Tab = 'all' | CategoryKey;

// 마켓 홈: 검색 / 카테고리 탭 / 카테고리별 목록. 아직 입점한 곳이 없는 카테고리는 "입점 준비 중"으로 보여 준다.
export default function MarketScreen() {
  const { profile } = useProfile();
  const neighborhood = profile?.neighborhood ?? null;
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');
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
  const featured = [...kidsCafes].sort((a, b) => Number(b.district === mine) - Number(a.district === mine) || byYoungest(a, b));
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
              <Ionicons name="close-circle" size={20} color={muted} />
            </Pressable>
          ) : null}
          <Ionicons name="search" size={24} color={colors.primary} />
        </View>

        {q ? (
          <SearchResults query={q} foods={foods} partners={partners} partnerCovers={partnerCovers} />
        ) : (
          <>
            <View style={styles.iconGrid}>
              {CATEGORIES.map((c) => {
                const on = tab === c.key;
                return (
                  <Pressable
                    key={c.key}
                    accessibilityRole="button"
                    accessibilityLabel={c.label}
                    accessibilityState={{ selected: on }}
                    onPress={() => setTab(on ? 'all' : c.key)}
                    style={styles.iconItem}>
                    <View style={[styles.iconCircle, on && styles.iconCircleOn]}>
                      <Ionicons name={c.icon} size={30} color={on ? '#FFFFFF' : colors.primary} />
                    </View>
                    <Text style={[styles.iconLabel, on && styles.iconLabelOn]} numberOfLines={1}>
                      {c.short}
                    </Text>
                    {c.ready ? null : <Text style={styles.iconSoon}>준비 중</Text>}
                  </Pressable>
                );
              })}
            </View>

            {tab === 'all' ? (
              <Pressable accessibilityRole="link" onPress={() => Linking.openURL(APPLY_URL)} style={styles.banner}>
                <View style={styles.bannerText}>
                  <Text style={styles.bannerSmall}>육아 가게 사장님이세요?</Text>
                  <Text style={styles.bannerTitle}>맘픽 마켓 입점 모집</Text>
                  <Text style={styles.bannerSub}>입점비 · 수수료 · 광고비 0원</Text>
                </View>
                <View style={styles.bannerCta}>
                  <Text style={styles.bannerCtaLabel}>신청하기</Text>
                </View>
              </Pressable>
            ) : (
              <View style={styles.divider} />
            )}

            <View style={styles.sections}>
              {tab === 'all' || tab === 'kids' ? (
                <KidsSection partners={partners} partnerCovers={partnerCovers} featured={featured} limit={tab === 'all' ? 4 : 12} />
              ) : null}
              {tab === 'all' || tab === 'food' ? <FoodSection foods={foods} state={foodState} /> : null}
              {tab === 'goods' || tab === 'etc' ? <ComingSoon label={CATEGORIES.find((c) => c.key === tab)?.label ?? ''} /> : null}
              {tab === 'all' || tab === 'kids' ? (
                <Text style={styles.note}>
                  서울형 키즈카페 정보는 서울시 공개 자료를 모은 것이에요. 이용 연령과 예약은 방문 전에 서울시 예약 사이트에서 확인해 주세요.
                </Text>
              ) : null}
            </View>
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

function SectionHeader({ title, sub, onMore }: { title: string; sub?: string; onMore?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleRow}>
        <KeepWords text={title} style={styles.sectionTitle} />
        {sub ? <Text style={styles.sectionSub}>{sub}</Text> : null}
      </View>
      {onMore ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${title} 전체보기`} onPress={onMore} style={styles.more}>
          <Text style={styles.moreLabel}>전체보기</Text>
          <Ionicons name="chevron-forward" size={16} color={muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

type KidsSectionProps = {
  partners: PartnerCafe[];
  partnerCovers: Record<string, string>;
  featured: KidsCafe[];
  limit: number;
};

function KidsSection({ partners, partnerCovers, featured, limit }: KidsSectionProps) {
  return (
    <View style={styles.block}>
      <SectionHeader title="키즈카페·놀이공간" onMore={() => router.push('/market/kids-cafes')} />
      {partners.length ? (
        <>
          <Text style={styles.subLabel}>맘픽 제휴</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
            {partners.map((c) => (
              <PartnerCafeTile key={c.id} cafe={c} cover={partnerCovers[c.photos[0]]} />
            ))}
          </ScrollView>
        </>
      ) : null}
      <View style={styles.subRow}>
        <Text style={styles.subTitle}>서울형 키즈카페 {kidsCafes.length}곳</Text>
        <Pressable accessibilityRole="link" onPress={openBirthCafes} hitSlop={8}>
          <Text style={styles.linkLabel}>0세부터 갈 수 있는 {birthCafes.length}곳</Text>
        </Pressable>
      </View>
      {featured.slice(0, limit).map((c) => (
        <CafeLine key={c.name} cafe={c} />
      ))}
      <Pressable accessibilityRole="button" onPress={() => router.push('/market/kids-cafes')} style={styles.moreRow}>
        <Text style={styles.moreRowLabel}>서울형 키즈카페 모두 보기</Text>
        <Ionicons name="chevron-forward" size={16} color={muted} />
      </Pressable>
    </View>
  );
}

// 키즈카페 한 줄: 이름과 동네는 왼쪽, 이용 연령은 오른쪽
function CafeLine({ cafe }: { cafe: KidsCafe }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${cafe.title}, ${cafe.minAge}~${cafe.maxAge}세, ${cafe.dong}`}
      accessibilityHint="서울시 예약 목록을 열어요"
      onPress={() => openReservation(cafe)}
      style={({ pressed }) => [styles.cafeLine, pressed && styles.pressed]}>
      <View style={styles.cafeThumb}>
        <Ionicons name="balloon" size={28} color="#D9CFC8" />
      </View>
      <View style={styles.cafeLineText}>
        <Text style={styles.cafeName} numberOfLines={1}>{shortName(cafe)}</Text>
        <Text style={styles.cafeMeta} numberOfLines={1}>
          {cafe.district} {cafe.dong} · 정원 {cafe.capacity}명
        </Text>
        <View style={styles.tagRow}>
          <Text style={styles.tag}>
            {cafe.minAge}~{cafe.maxAge}세
          </Text>
          {cafe.minAge === 0 ? <Text style={[styles.tag, styles.tagBrand]}>0세 가능</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

function FoodSection({ foods, state }: { foods: Product[]; state: 'loading' | 'failed' | 'ready' }) {
  return (
    <View style={styles.block}>
      <SectionHeader title="이유식·유아 식품" sub="주문 준비 중" onMore={() => router.push('/market/babyfood')} />
      {state === 'loading' ? (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      ) : foods.length ? (
        <View style={styles.foodGrid}>
          <ProductGrid products={foods} />
        </View>
      ) : (
        <Text style={styles.empty}>
          {state === 'failed' ? '상품을 불러오지 못했어요. 잠시 후 다시 열어 주세요.' : '아직 등록된 상품이 없어요.'}
        </Text>
      )}
    </View>
  );
}

function ComingSoon({ label }: { label: string }) {
  return (
    <View style={styles.block}>
      <SectionHeader title={label} />
      <Text style={styles.emptyTitle}>아직 입점한 곳이 없어요</Text>
      <Text style={styles.empty}>맘픽에 소개하고 싶은 가게가 있다면 입점을 신청해 주세요. 신청서는 대표 사이트에서 작성해요.</Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(APPLY_URL)} style={styles.applyButton}>
        <Text style={styles.applyLabel}>입점 신청하기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    paddingBottom: 32,
  },
  pressed: {
    opacity: 0.7,
  },
  location: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationLabel: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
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
    backgroundColor: '#FFFFFF',
  },
  iconGrid: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingBottom: 14,
  },
  iconItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 6,
  },
  iconCircle: {
    width: 62,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#FFF1F2',
  },
  iconCircleOn: {
    backgroundColor: colors.primary,
  },
  iconLabel: {
    fontSize: 14,
    color: colors.text,
  },
  iconLabelOn: {
    fontWeight: '700',
  },
  iconSoon: {
    marginTop: -4,
    fontSize: 11,
    color: muted,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: '#FDECEE',
  },
  bannerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  bannerSmall: {
    fontSize: 13,
    color: '#AC3845',
  },
  bannerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.text,
  },
  bannerSub: {
    marginTop: 2,
    fontSize: 13,
    color: muted,
  },
  bannerCta: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.primary,
  },
  bannerCtaLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  divider: {
    borderTopWidth: 8,
    borderTopColor: '#F4F1EE',
  },
  foodGrid: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  cafeThumb: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#F4F1EE',
  },
  tagRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  tag: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#F4F1EE',
    fontSize: 12,
    color: '#4A403B',
  },
  tagBrand: {
    backgroundColor: '#FDECEE',
    color: '#AC3845',
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  tabsWrap: {
    borderBottomWidth: 1,
    borderBottomColor: line,
  },
  tabs: {
    paddingHorizontal: 8,
  },
  tab: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabOn: {
    borderBottomColor: colors.text,
  },
  tabLabel: {
    fontSize: 16,
    color: muted,
  },
  tabLabelOn: {
    fontWeight: '700',
    color: colors.text,
  },
  sections: {
    paddingTop: 8,
  },
  block: {
    paddingBottom: 12,
    marginBottom: 4,
    borderBottomWidth: 8,
    borderBottomColor: '#F4F1EE',
  },
  blockTitle: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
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
    alignItems: 'baseline',
    gap: 8,
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
  },
  sectionSub: {
    fontSize: 13,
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
  subRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  subLabel: {
    paddingHorizontal: 16,
    paddingTop: 4,
    fontSize: 14,
    fontWeight: '700',
    color: '#4A403B',
  },
  subTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4A403B',
  },
  linkLabel: {
    fontSize: 14,
    color: '#AC3845',
    textDecorationLine: 'underline',
  },
  carousel: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  cafeLine: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: line,
  },
  cafeLineText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cafeName: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    color: colors.text,
  },
  cafeMeta: {
    fontSize: 13,
    lineHeight: 18,
    color: muted,
  },
  cafeAge: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  moreRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderTopWidth: 1,
    borderTopColor: line,
  },
  moreRowLabel: {
    fontSize: 15,
    color: '#4A403B',
  },
  plainRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  plainRowTitle: {
    fontSize: 16,
    color: colors.text,
  },
  loading: {
    marginVertical: 24,
  },
  emptyTitle: {
    paddingHorizontal: 16,
    paddingTop: 16,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  empty: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
    fontSize: 15,
    lineHeight: 22,
    color: muted,
  },
  applyButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.text,
  },
  applyLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  note: {
    paddingHorizontal: 16,
    paddingTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: muted,
  },
  resultTitle: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  resultGrid: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
});

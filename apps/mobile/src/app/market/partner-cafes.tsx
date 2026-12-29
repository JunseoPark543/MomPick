import { KIDS_CAFE_NOTICES } from '@mompick/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import ChoiceSheet from '@/components/market/ChoiceSheet';
import FilterChip from '@/components/market/FilterChip';
import { PartnerCafeCard } from '@/components/market/PartnerCafeCard';
import RegionPicker from '@/components/RegionPicker';
import { colors } from '@/constants/theme';
import { fromBirthMonthDate, monthsOld } from '@/lib/childAge';
import {
  AGE_CHOICES,
  currentPosition,
  distanceKm,
  fetchPartnerCafes,
  fitsAge,
  formatDistance,
  type AgeChoice,
  type PartnerCafe,
  type Position,
} from '@/lib/partnerCafes';
import { useProfile } from '@/lib/profile';

const muted = '#6F645E';

type Sort = 'recent' | 'near';

// 맘픽 제휴 키즈카페 목록: 지역 · 이용 월령 · 영아 공간 · 수유실 · 주차 필터, 최근 등록순 / 가까운 순
export default function PartnerCafesScreen() {
  const { profile, childBirthMonth } = useProfile();
  const [cafes, setCafes] = useState<PartnerCafe[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [state, setState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [district, setDistrict] = useState<string | null>(null);
  const [ageKey, setAgeKey] = useState<string | null>(null);
  const [infantZone, setInfantZone] = useState(false);
  const [nursingRoom, setNursingRoom] = useState(false);
  const [parking, setParking] = useState(false);
  const [sort, setSort] = useState<Sort>('recent');
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [picking, setPicking] = useState<'region' | 'age' | null>(null);

  useEffect(() => {
    let active = true;
    fetchPartnerCafes().then((result) => {
      if (!active) return;
      setCafes(result.cafes);
      setCovers(result.covers);
      setState(result.failed ? 'failed' : 'ready');
    });
    return () => {
      active = false;
    };
  }, []);

  // 아이 출생 연월을 등록했으면 '우리 아이' 월령을 맨 위에 둔다
  const childMonths = childBirthMonth ? monthsOld(fromBirthMonthDate(childBirthMonth)) : null;
  const ageChoices: AgeChoice[] = [
    ...(childMonths !== null && childMonths >= 0 ? [{ key: 'child', label: `우리 아이 (${childMonths}개월)`, min: childMonths, max: childMonths }] : []),
    ...AGE_CHOICES,
  ];
  const age = ageChoices.find((a) => a.key === ageKey) ?? null;
  const districts = [...new Set(cafes.flatMap((c) => (c.neighborhood ? [c.neighborhood.sigungu] : [])))].sort((a, b) => a.localeCompare(b, 'ko'));
  const mySigungu = profile?.neighborhood?.sigungu ?? null;

  const filtered = cafes.filter(
    (c) =>
      (!district || c.neighborhood?.sigungu === district) &&
      (!age || fitsAge(c, age)) &&
      (!infantZone || c.has_infant_zone) &&
      (!nursingRoom || c.has_nursing_room) &&
      (!parking || c.parking_type === 'free' || c.parking_type === 'paid'),
  );
  const distances = new Map(filtered.map((c) => [c.id, position ? distanceKm(position, c) : null]));
  // 가까운 순: 좌표가 없는 곳은 뒤로 (그 안에서는 최근 등록순 그대로)
  const list =
    sort === 'near' && position
      ? [...filtered].sort((a, b) => (distances.get(a.id) ?? Infinity) - (distances.get(b.id) ?? Infinity))
      : filtered;
  const filtering = !!district || !!age || infantZone || nursingRoom || parking;

  function resetFilters() {
    setDistrict(null);
    setAgeKey(null);
    setInfantZone(false);
    setNursingRoom(false);
    setParking(false);
  }

  async function toggleSort() {
    setLocationError('');
    if (sort === 'near') return setSort('recent');
    setLocating(true);
    try {
      setPosition(await currentPosition());
      setSort('near');
    } catch {
      setLocationError('위치를 확인하지 못해 최근 등록순으로 보여 드려요. 브라우저에서 위치 사용을 허용하면 가까운 순으로 볼 수 있어요.');
    } finally {
      setLocating(false);
    }
  }

  const sortLabel = locating ? '위치 확인 중…' : sort === 'near' ? '가까운 순' : '최근 등록순';

  if (state === 'loading') return <ActivityIndicator color={colors.primary} style={styles.loading} />;

  return (
    <View style={styles.screen}>
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => {
          const km = distances.get(item.id);
          return <PartnerCafeCard cafe={item} cover={covers[item.photos[0]]} distance={sort === 'near' && km != null ? formatDistance(km) : undefined} />;
        }}
        ListHeaderComponent={
          <View>
            <Text style={styles.intro}>{KIDS_CAFE_NOTICES.partner} 맘픽은 광고비·수수료를 받지 않아요.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <FilterChip icon="swap-vertical" label={sortLabel} accessibilityLabel={`정렬 바꾸기, 지금 ${sortLabel}`} onPress={toggleSort} />
              <FilterChip
                menu
                label={district ?? '지역'}
                selected={!!district}
                accessibilityLabel={`지역 고르기, 지금 ${district ?? '서울 전체'}`}
                onPress={() => setPicking('region')}
              />
              <FilterChip
                menu
                label={age?.label ?? '이용 월령'}
                selected={!!age}
                accessibilityLabel={`이용 월령 고르기, 지금 ${age?.label ?? '전체'}`}
                onPress={() => setPicking('age')}
              />
              <FilterChip label="영아 전용 공간" selected={infantZone} onPress={() => setInfantZone(!infantZone)} />
              <FilterChip label="수유실" selected={nursingRoom} onPress={() => setNursingRoom(!nursingRoom)} />
              <FilterChip label="주차" selected={parking} onPress={() => setParking(!parking)} />
            </ScrollView>
            {locationError ? <Text style={styles.locationError}>{locationError}</Text> : null}
            <View style={styles.count}>
              <Text style={styles.countLabel}>
                <Text style={styles.countNumber}>{list.length}</Text>곳
              </Text>
              {filtering ? (
                <Pressable accessibilityRole="button" onPress={resetFilters} hitSlop={8}>
                  <Text style={styles.reset}>필터 초기화</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          state === 'failed' ? (
            <Text style={styles.empty}>목록을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</Text>
          ) : cafes.length ? (
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>조건에 맞는 키즈카페가 없어요.</Text>
              <Pressable accessibilityRole="button" onPress={resetFilters} style={styles.resetButton}>
                <Text style={styles.resetButtonLabel}>필터 초기화</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>아직 공개된 제휴 키즈카페가 없어요.</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/market/kids-cafes')} style={styles.resetButton}>
                <Text style={styles.resetButtonLabel}>서울형 키즈카페 보기</Text>
              </Pressable>
            </View>
          )
        }
        ListFooterComponent={
          <Text style={styles.note}>
            {KIDS_CAFE_NOTICES.role} {KIDS_CAFE_NOTICES.visit}
          </Text>
        }
      />
      <RegionPicker
        visible={picking === 'region'}
        value={district}
        mySigungu={mySigungu && districts.includes(mySigungu) ? mySigungu : null}
        sigunguList={districts}
        onSelect={setDistrict}
        onClose={() => setPicking(null)}
      />
      <ChoiceSheet
        visible={picking === 'age'}
        title="이용 월령"
        allLabel="전체 월령"
        choices={ageChoices}
        value={ageKey}
        onSelect={setAgeKey}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  loading: {
    marginTop: 48,
  },
  intro: {
    marginHorizontal: 16,
    marginTop: 4,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    fontSize: 14,
    lineHeight: 21,
    color: '#AC3845',
  },
  chips: {
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  locationError: {
    marginHorizontal: 16,
    marginBottom: 8,
    fontSize: 13,
    lineHeight: 20,
    color: colors.error,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F2ECE7',
  },
  countLabel: {
    fontSize: 14,
    color: '#4A403B',
  },
  countNumber: {
    fontWeight: '800',
    color: colors.text,
  },
  reset: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  emptyBox: {
    alignItems: 'center',
    gap: 4,
    paddingBottom: 16,
  },
  empty: {
    padding: 24,
    paddingBottom: 12,
    fontSize: 15,
    textAlign: 'center',
    color: muted,
  },
  resetButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resetButtonLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  note: {
    padding: 16,
    paddingBottom: 32,
    fontSize: 13,
    lineHeight: 20,
    color: muted,
  },
});

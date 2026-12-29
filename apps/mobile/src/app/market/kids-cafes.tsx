import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import FilterChip from '@/components/market/FilterChip';
import KidsCafeRow from '@/components/market/KidsCafeRow';
import RegionPicker from '@/components/RegionPicker';
import { colors } from '@/constants/theme';
import { byYoungest, cafeDistricts, fromBirth, isCityRun, kidsCafes, matchesCafe, type KidsCafe } from '@/lib/kidsCafes';
import { fetchPartnerCafes } from '@/lib/partnerCafes';
import { useProfile } from '@/lib/profile';

const muted = '#6F645E';
const byName = (a: KidsCafe, b: KidsCafe) => a.title.localeCompare(b.title, 'ko');

// 서울형 키즈카페 전체 목록 (from=birth 로 열면 0세부터 갈 수 있는 곳만)
export default function KidsCafesScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { profile } = useProfile();
  const mySigungu = profile?.neighborhood?.sigungu ?? null;
  const [onlyBirth, setOnlyBirth] = useState(from === 'birth');
  const [onlyCity, setOnlyCity] = useState(false);
  const [district, setDistrict] = useState<string | null>(null);
  const [sortByName, setSortByName] = useState(false);
  const [picking, setPicking] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [partnerCount, setPartnerCount] = useState(0);

  // 맘픽 제휴 키즈카페가 공개돼 있으면 위쪽에 바로가기를 보여 준다
  useEffect(() => {
    let active = true;
    fetchPartnerCafes().then(({ cafes }) => active && setPartnerCount(cafes.length));
    return () => {
      active = false;
    };
  }, []);

  const list = kidsCafes
    .filter((c) => (!onlyBirth || fromBirth(c)) && (!onlyCity || isCityRun(c)) && (!district || c.district === district) && matchesCafe(c, query))
    .sort(sortByName ? byName : byYoungest);
  const sortLabel = sortByName ? '가나다순' : '어린 연령순';

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={searching ? '검색 닫기' : '키즈카페 검색'}
              onPress={() => {
                setSearching(!searching);
                setQuery('');
              }}
              hitSlop={10}
              style={styles.headerButton}>
              <Ionicons name={searching ? 'close' : 'search-outline'} size={24} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={list}
        keyExtractor={(c) => c.name}
        renderItem={({ item }) => <KidsCafeRow cafe={item} />}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            {partnerCount ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push('/market/partner-cafes')}
                style={({ pressed }) => [styles.partnerLink, pressed && styles.pressed]}>
                <Text style={styles.partnerLabel}>맘픽 제휴 키즈카페 {partnerCount}곳 보기</Text>
                <Ionicons name="chevron-forward" size={18} color="#AC3845" />
              </Pressable>
            ) : null}
            {searching ? (
              <TextInput
                autoFocus
                value={query}
                onChangeText={setQuery}
                accessibilityLabel="지점명 또는 동네 검색"
                placeholder="지점명 또는 동네 검색"
                placeholderTextColor={muted}
                style={styles.search}
              />
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <FilterChip
                icon="swap-vertical"
                label={sortLabel}
                accessibilityLabel={`정렬 바꾸기, 지금 ${sortLabel}`}
                onPress={() => setSortByName(!sortByName)}
              />
              <FilterChip label="0세부터" selected={onlyBirth} onPress={() => setOnlyBirth(!onlyBirth)} />
              <FilterChip
                menu
                label={district ?? '지역'}
                selected={!!district}
                accessibilityLabel={`지역 고르기, 지금 ${district ?? '서울 전체'}`}
                onPress={() => setPicking(true)}
              />
              <FilterChip label="시립" selected={onlyCity} onPress={() => setOnlyCity(!onlyCity)} />
            </ScrollView>
            <View style={styles.count}>
              <Text style={styles.countLabel}>
                <Text style={styles.countNumber}>{list.length}</Text>곳
              </Text>
              <Text style={styles.source}>서울시 공개 자료 기준</Text>
            </View>
          </View>
        }
        ListEmptyComponent={<Text style={styles.empty}>조건에 맞는 지점이 없어요.</Text>}
        ListFooterComponent={
          <Text style={styles.note}>지점을 누르면 서울시 예약 목록이 열려요. 이용 연령과 예약은 방문 전에 꼭 확인해 주세요.</Text>
        }
      />
      <RegionPicker
        visible={picking}
        value={district}
        mySigungu={mySigungu && cafeDistricts.includes(mySigungu) ? mySigungu : null}
        sigunguList={cafeDistricts}
        onSelect={setDistrict}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  partnerLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 4,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  partnerLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#AC3845',
  },
  pressed: {
    opacity: 0.8,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    minHeight: 48,
    marginHorizontal: 16,
    marginTop: 4,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#F5F0EC',
    fontSize: 16,
    color: colors.text,
  },
  chips: {
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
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
  source: {
    fontSize: 13,
    color: muted,
  },
  empty: {
    padding: 24,
    fontSize: 15,
    textAlign: 'center',
    color: muted,
  },
  note: {
    padding: 16,
    paddingBottom: 32,
    fontSize: 13,
    lineHeight: 20,
    color: muted,
  },
});

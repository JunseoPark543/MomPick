import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import FilterChip from '@/components/market/FilterChip';
import ProductGrid from '@/components/market/ProductGrid';
import { colors } from '@/constants/theme';
import { discountRate, fetchBabyFoods, type Product } from '@/lib/market';

type Sort = 'recommended' | 'low' | 'high';

const muted = '#6F645E';
const SORT_LABELS: Record<Sort, string> = { recommended: '추천순', low: '낮은 가격순', high: '높은 가격순' };
const NEXT_SORT: Record<Sort, Sort> = { recommended: 'low', low: 'high', high: 'recommended' };

// 이유식 전체 목록. 주문·결제는 준비 중이라 둘러보기만 한다.
export default function BabyFoodScreen() {
  const [foods, setFoods] = useState<Product[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [sort, setSort] = useState<Sort>('recommended');
  const [inStock, setInStock] = useState(false);
  const [onSale, setOnSale] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchBabyFoods().then(({ foods: list, failed }) => {
        if (!active) return;
        setFoods(list);
        setLoadState(failed ? 'failed' : 'ready');
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const list = foods.filter((f) => (!inStock || f.stock > 0) && (!onSale || discountRate(f) > 0) && f.name.includes(query.trim()));
  if (sort !== 'recommended') list.sort((a, b) => (sort === 'low' ? a.price - b.price : b.price - a.price));

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={searching ? '검색 닫기' : '이유식 검색'}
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {searching ? (
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="이유식 상품명 검색"
            placeholder="이유식 상품명 검색"
            placeholderTextColor={muted}
            style={styles.search}
          />
        ) : null}
        <View style={styles.notice}>
          <Ionicons name="information-circle-outline" size={18} color="#5C4A2E" />
          <Text style={styles.noticeText}>
            <Text style={styles.noticeStrong}>주문 준비 중</Text> · 둘러보기만 할 수 있어요
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <FilterChip
            icon="swap-vertical"
            label={SORT_LABELS[sort]}
            accessibilityLabel={`정렬 바꾸기, 지금 ${SORT_LABELS[sort]}`}
            onPress={() => setSort(NEXT_SORT[sort])}
          />
          <FilterChip label="품절 제외" selected={inStock} onPress={() => setInStock(!inStock)} />
          <FilterChip label="할인 중" selected={onSale} onPress={() => setOnSale(!onSale)} />
        </ScrollView>

        {loadState === 'loading' ? (
          <ActivityIndicator color={colors.primary} style={styles.loading} />
        ) : loadState === 'failed' ? (
          <Text style={styles.empty}>상품을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</Text>
        ) : list.length ? (
          <View style={styles.grid}>
            <ProductGrid products={list} />
          </View>
        ) : (
          <Text style={styles.empty}>{foods.length ? '조건에 맞는 상품이 없어요.' : '아직 등록된 이유식이 없어요.'}</Text>
        )}
      </ScrollView>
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
    marginBottom: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#F5F0EC',
    fontSize: 16,
    color: colors.text,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#FFF3DE',
  },
  noticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: '#5C4A2E',
  },
  noticeStrong: {
    fontWeight: '700',
  },
  chips: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  loading: {
    marginTop: 40,
  },
  grid: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  empty: {
    padding: 24,
    fontSize: 15,
    textAlign: 'center',
    color: muted,
  },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import TopBar from '@/components/TopBar';
import { colors } from '@/constants/theme';
import type { Product } from '@/lib/market';
import cafes from '@/lib/seoulKidsCafes.json';
import { supabase } from '@/lib/supabase';

type Food = Pick<Product, 'id' | 'name' | 'price' | 'description' | 'stock'>;
const categories = ['키즈카페', '이유식'] as const;

export default function MarketScreen() {
  const [category, setCategory] = useState<typeof categories[number]>('키즈카페');
  const [query, setQuery] = useState('');
  const [foods, setFoods] = useState<Food[]>([]);
  const [status, setStatus] = useState('상품을 불러오는 중이에요.');
  const isCafe = category === '키즈카페';

  useFocusEffect(useCallback(() => {
    if (isCafe) return;
    let active = true;
    async function load() {
      setStatus('상품을 불러오는 중이에요.');
      const { data, error } = await supabase.from('products')
        .select('id,name,price,description,stock')
        .eq('category', 'babyfood').eq('is_active', true).order('sort_order');
      if (!active) return;
      setFoods(data ?? []);
      setStatus(error ? '상품을 불러오지 못했어요. 잠시 후 다시 열어 주세요.' : '');
    }
    load();
    return () => { active = false; };
  }, [isCafe]));

  const matches = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());
  const places = cafes.filter(c => matches(c.name + ' ' + c.address));
  const items = foods.filter(f => matches(f.name));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TopBar><Text style={[s.title, { fontSize: 24 }]}>마켓</Text></TopBar>
      <View style={s.header}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {categories.map(label => {
            const selected = category === label;
            return (
              <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected }}
                onPress={() => { if (!selected) { setCategory(label); setQuery(''); } }}
                style={[s.tab, selected && { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
                <Ionicons name={label === '키즈카페' ? 'balloon-outline' : 'restaurant-outline'}
                  size={23} color={selected ? colors.primary : colors.textMuted} />
                <Text style={s.title}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput value={query} onChangeText={setQuery} style={s.input}
          accessibilityLabel={category + ' 검색'} placeholder={isCafe ? '지점명 또는 동네 검색' : '이유식 상품명 검색'} />
      </View>
      <ScrollView key={category + query} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
        {isCafe ? <>
          <Text style={s.title}>서울형 키즈카페 · {places.length}곳</Text>
          <Text style={s.body}>서울시 공개 자료에서 일부 지점을 모았어요. 방문 전 지점별 이용 연령과 예약 가능 여부를 확인해 주세요.</Text>
          {!places.length && <Text style={s.body}>검색한 지점이 없어요.</Text>}
          {places.map(c => (
            <View key={c.name} style={s.card}>
              <Text style={s.title}>{c.name}</Text>
              <Text style={s.age}>연나이 {c.age}</Text>
              <Text style={s.body}>{c.address}</Text>
              <Text style={s.body}>{c.phone}</Text>
              <Pressable accessibilityRole="link" onPress={() => Linking.openURL(c.source)} style={s.link}>
                <Text style={s.age}>서울시 예약 목록 보기 ↗</Text>
              </Pressable>
            </View>
          ))}
        </> : <>
          <Text style={s.title}>이유식 둘러보기</Text>
          <Text style={s.body}>주문과 결제는 준비 중이에요.</Text>
          {status || !items.length ? (
            <Text style={s.body}>{status || (foods.length ? '검색한 상품이 없어요.' : '아직 등록된 이유식이 없어요.')}</Text>
          ) : items.map(f => (
            <View key={f.id} style={s.card}>
              <Text style={s.title}>{f.name}</Text>
              {!!f.description && <Text style={s.body}>{f.description}</Text>}
              <Text style={s.title}>{f.price.toLocaleString('ko-KR')}원{f.stock <= 0 ? ' · 품절' : ''}</Text>
            </View>
          ))}
        </>}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  header: { padding: 16, paddingTop: 6, gap: 14, backgroundColor: colors.surface },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  input: { fontSize: 16, color: colors.text, backgroundColor: colors.background, borderRadius: 14, padding: 14 },
  list: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 18, gap: 8, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: '#675953' },
  age: { color: '#AC3845', fontSize: 15, fontWeight: '600' },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primarySoft },
});

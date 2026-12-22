import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import AppButton from '@/components/AppButton';
import StepFrame from '@/components/onboarding/StepFrame';
import { colors, fontSize } from '@/constants/theme';
import { findNearbyDistrict } from '@/lib/localDistrict';
import { useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

type Neighborhood = {
  code: string;
  sigungu: string;
  dong: string;
};

type Props = {
  // 내 정보 수정에서 쓸 때: 저장 후 할 일과 버튼 문구
  onDone?: () => void;
  submitLabel?: string;
};

export default function NeighborhoodStep({ onDone, submitLabel }: Props) {
  const { profile, refresh } = useProfile();
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[] | null>(null);
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(profile?.neighborhood_code ?? null);
  const [errorMessage, setErrorMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState('');
  const positionRequest = useRef(0);

  async function locate() {
    const request = ++positionRequest.current;
    setLocating(true);
    setLocationNote('');
    try {
      const code = await findNearbyDistrict();
      if (request !== positionRequest.current) return;
      const place = neighborhoods?.find((n) => n.code === code);
      if (!place) {
        setLocationNote('서울 지역을 찾지 못했어요. 직접 골라 주세요.');
        return;
      }
      setSelectedCode(place.code);
      setQuery(place.sigungu + ' ' + place.dong);
      setLocationNote('현재 위치로 찾은 동네예요. 맞는지 확인하고 저장해 주세요.');
    } catch {
      if (request === positionRequest.current) setLocationNote('위치를 확인하기 어려워요. 아래에서 직접 골라 주세요.');
    } finally {
      if (request === positionRequest.current) setLocating(false);
    }
  }

  function manual() {
    positionRequest.current++;
    setLocating(false);
    setLocationNote('직접 선택한 동네예요.');
  }

  useEffect(() => {
    supabase
      .from('neighborhoods')
      .select('code, sigungu, dong')
      .order('sigungu')
      .order('dong')
      .then(({ data, error }) => {
        if (error) {
          setErrorMessage('동네 목록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
          setNeighborhoods([]);
          return;
        }
        setNeighborhoods(data);
      });
  }, []);

  // "역삼", "강남구 역삼" 처럼 띄어 써도 찾을 수 있게 한다
  const filtered = useMemo(() => {
    const words = query.trim().split(/\s+/).filter(Boolean);
    if (!neighborhoods || words.length === 0) return neighborhoods ?? [];
    return neighborhoods.filter((n) => words.every((w) => `${n.sigungu} ${n.dong}`.includes(w)));
  }, [neighborhoods, query]);

  const selected = neighborhoods?.find((n) => n.code === selectedCode);

  async function handleDone() {
    if (!selectedCode || !profile) {
      setErrorMessage('동네를 하나 골라 주세요.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    const { error } = await supabase.from('profiles').update({ neighborhood_code: selectedCode }).eq('id', profile.id);
    if (error) {
      setSaving(false);
      setErrorMessage('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    // 시작하기 중이면 프로필을 다시 불러오는 순간 자동으로 홈 화면으로 넘어간다
    await refresh();
    setSaving(false);
    onDone?.();
  }

  return (
    <StepFrame
      scroll={false}
      title="우리 동네를 골라 주세요"
      description="서울 동네를 직접 고르거나 현재 위치로 찾아보세요. 좌표는 기기에서만 사용하고 동 이름만 저장해요."
      footer={
        <>
          {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
          <AppButton
            title={selected ? submitLabel ?? `${selected.dong}에서 시작하기` : '동네를 골라 주세요'}
            onPress={handleDone}
            loading={saving}
            disabled={!selected || locating}
          />
        </>
      }>
      <AppButton title="현재 위치로 동네 찾기" variant="text" onPress={locate} loading={locating} disabled={!neighborhoods || saving} />
      {!!locationNote && <Text accessibilityLiveRegion="polite" style={{ color: colors.text, marginBottom: 8 }}>{locationNote}</Text>}
      <View style={styles.search}>
        <Ionicons name="search" size={22} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={(value) => { manual(); setLocationNote(''); setSelectedCode(null); setQuery(value); }}
          placeholder="동 이름 검색 (예: 역삼, 강남구)"
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          autoCorrect={false}
        />
      </View>

      {neighborhoods === null ? (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      ) : (
        <FlatList
          style={styles.list}
          data={filtered}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.empty}>찾는 동네가 없어요.</Text>}
          renderItem={({ item }) => {
            const isSelected = item.code === selectedCode;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => { manual(); setSelectedCode(item.code); }}
                style={[styles.item, isSelected && styles.itemSelected]}>
                <Text style={styles.itemGu}>{item.sigungu}</Text>
                <Text style={[styles.itemDong, isSelected && styles.itemDongSelected]}>{item.dong}</Text>
                {isSelected ? <Ionicons name="checkmark-circle" size={24} color={colors.primary} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.body,
    color: colors.text,
    paddingVertical: 12,
  },
  loading: {
    marginTop: 24,
  },
  list: {
    flex: 1,
    marginHorizontal: -8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  itemSelected: {
    backgroundColor: colors.primarySoft,
  },
  itemGu: {
    width: 72,
    fontSize: fontSize.caption,
    color: colors.textMuted,
  },
  itemDong: {
    flex: 1,
    fontSize: fontSize.body,
    color: colors.text,
  },
  itemDongSelected: {
    fontWeight: '700',
  },
  empty: {
    fontSize: fontSize.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 24,
  },
  error: {
    fontSize: fontSize.body,
    color: colors.error,
  },
});

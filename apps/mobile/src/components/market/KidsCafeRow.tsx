import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { ageTone, fromBirth, openReservation, type KidsCafe } from '@/lib/kidsCafes';

// 키즈카페 목록 한 줄: 연령 / 이름 / 동·정원 / 주소 / 표시. 누르면 서울시 예약 목록을 연다.
export default function KidsCafeRow({ cafe }: { cafe: KidsCafe }) {
  const tone = ageTone(cafe);
  const ages = `${cafe.minAge}~${cafe.maxAge}`;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${cafe.title}, ${ages}세, ${cafe.dong}`}
      accessibilityHint="서울시 예약 목록을 열어요"
      onPress={() => openReservation(cafe)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={[styles.thumb, { backgroundColor: tone.background }]}>
        <Text style={[styles.age, { color: tone.text }]}>{ages}</Text>
        <Text style={[styles.ageUnit, { color: tone.text }]}>세</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>{cafe.title}</Text>
        <Text style={styles.meta}>{cafe.dong} · 정원 {cafe.capacity}명</Text>
        <Text style={styles.street} numberOfLines={1}>{cafe.street}</Text>
        {fromBirth(cafe) || cafe.name.includes('영어') ? (
          <View style={styles.tags}>
            {fromBirth(cafe) ? <Text style={[styles.tag, styles.babyTag]}>0세 이용 가능</Text> : null}
            {cafe.name.includes('영어') ? <Text style={styles.tag}>영어 키즈카페</Text> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 14,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F2ECE7',
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  age: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -1,
    lineHeight: 28,
  },
  ageUnit: {
    fontSize: 13,
    fontWeight: '700',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 24,
    color: colors.text,
  },
  meta: {
    fontSize: 14,
    lineHeight: 20,
    color: '#4A403B',
  },
  street: {
    fontSize: 14,
    lineHeight: 20,
    color: '#6F645E',
  },
  tags: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 3,
  },
  tag: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F4F1EE',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    color: '#4A403B',
  },
  babyTag: {
    backgroundColor: colors.primarySoft,
    color: '#AC3845',
  },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { formatAgeRange, formatWon, kidsCafeFeatures, parsePrices } from '@mompick/shared';
import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { fullName, hasActiveBenefit, placeName, type PartnerCafe } from '@/lib/partnerCafes';

const muted = '#6F645E';
const openCafe = (cafe: PartnerCafe) => router.push({ pathname: '/market/cafe/[id]', params: { id: cafe.id } });

// 대표 사진 (없거나 못 불러오면 풍선 그림)
export function CafeCover({ uri, height, radius = 14 }: { uri?: string; height: number; radius?: number }) {
  if (uri) return <Image source={{ uri }} resizeMode="cover" style={[styles.cover, { height, borderRadius: radius }]} />;
  return (
    <View style={[styles.cover, styles.coverEmpty, { height, borderRadius: radius }]}>
      <Ionicons name="balloon" size={36} color={colors.primary} />
    </View>
  );
}

function Badges({ cafe }: { cafe: PartnerCafe }) {
  return (
    <View style={styles.badges}>
      <Text style={[styles.badge, styles.partnerBadge]}>제휴 업체</Text>
      {hasActiveBenefit(cafe) ? <Text style={[styles.badge, styles.benefitBadge]}>맘픽 혜택</Text> : null}
    </View>
  );
}

function summaryLine(cafe: PartnerCafe) {
  return [formatAgeRange(cafe.min_months, cafe.max_months), formatWon(parsePrices(cafe.prices).child)].filter(Boolean).join(' · ');
}

// 목록 카드: 대표 사진 / 제휴·혜택 표시 / 이름 / 동네·거리 / 월령·아이 요금 / 특징 3개
export function PartnerCafeCard({ cafe, cover, distance }: { cafe: PartnerCafe; cover?: string; distance?: string }) {
  const features = kidsCafeFeatures(cafe);
  const place = [placeName(cafe), distance].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${fullName(cafe)}, ${place}, ${summaryLine(cafe)}`}
      onPress={() => openCafe(cafe)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View>
        <CafeCover uri={cover} height={180} />
        <View style={styles.overlay}>
          <Badges cafe={cafe} />
        </View>
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>{fullName(cafe)}</Text>
        {place ? <Text style={styles.meta}>{place}</Text> : null}
        <Text style={styles.price}>{summaryLine(cafe)}</Text>
        {features.length ? (
          <View style={styles.features}>
            {features.map((f) => (
              <Text key={f} style={styles.feature}>{f}</Text>
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

// 마켓 홈 가로 목록용 작은 카드
export function PartnerCafeTile({ cafe, cover }: { cafe: PartnerCafe; cover?: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${fullName(cafe)}, ${placeName(cafe)}, ${summaryLine(cafe)}`}
      onPress={() => openCafe(cafe)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View>
        <CafeCover uri={cover} height={124} />
        <View style={styles.overlay}>
          <Badges cafe={cafe} />
        </View>
      </View>
      <Text style={styles.tileName} numberOfLines={1}>{fullName(cafe)}</Text>
      <Text style={styles.tileMeta} numberOfLines={1}>{[placeName(cafe), summaryLine(cafe)].filter(Boolean).join(' · ')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.8,
  },
  cover: {
    width: '100%',
    backgroundColor: '#F6F1EC',
  },
  coverEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFEDE9',
  },
  overlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  partnerBadge: {
    backgroundColor: '#FFFFFF',
    color: '#AC3845',
  },
  benefitBadge: {
    backgroundColor: colors.primary,
    color: '#FFFFFF',
  },
  card: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F2ECE7',
    backgroundColor: colors.surface,
  },
  body: {
    gap: 3,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    lineHeight: 25,
    color: colors.text,
  },
  meta: {
    fontSize: 14,
    lineHeight: 20,
    color: muted,
  },
  price: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    color: '#4A403B',
  },
  features: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
  },
  feature: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F4F1EE',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 20,
    color: '#4A403B',
  },
  tile: {
    width: 188,
    gap: 6,
  },
  tileName: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    color: colors.text,
  },
  tileMeta: {
    marginTop: -4,
    fontSize: 13,
    lineHeight: 18,
    color: muted,
  },
});

import {
  formatAgeRange,
  formatDayHours,
  formatWon,
  isBenefitActive,
  KIDS_CAFE_CONTACT_EMAIL,
  KIDS_CAFE_INSPECTION_LABELS,
  KIDS_CAFE_INSURANCE_LABELS,
  KIDS_CAFE_NOTICES,
  KIDS_CAFE_PARKING_LABELS,
  label,
  parseBenefit,
  parseHours,
  parsePrices,
  seoulDayKey,
  seoulToday,
  WEEK_DAYS,
} from '@mompick/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CafeCover } from '@/components/market/PartnerCafeCard';
import { colors } from '@/constants/theme';
import { callCafe, fetchPartnerCafe, fullName, mapLinks, openBooking, placeName, type PartnerCafe } from '@/lib/partnerCafes';

const muted = '#6F645E';
const yesNo = (value: boolean) => (value ? '있음' : '없음');

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

// 이름 · 값 줄. 값이 비어 있는 줄은 숨긴다.
function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <View style={styles.rows}>
      {rows
        .filter(([, value]) => value)
        .map(([name, value]) => (
          <View key={name} style={styles.row}>
            <Text style={styles.rowName}>{name}</Text>
            <Text style={styles.rowValue}>{value}</Text>
          </View>
        ))}
    </View>
  );
}

function OutlineLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.outline, pressed && styles.pressed]}>
      <Text style={styles.outlineLabel}>{title}</Text>
    </Pressable>
  );
}

// 맘픽 제휴 키즈카페 상세: 문서에 정한 16개 영역을 위에서부터 차례로. 비어 있는 선택 영역은 숨긴다.
export default function PartnerCafeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cafe, setCafe] = useState<PartnerCafe | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [state, setState] = useState<'loading' | 'failed' | 'missing' | 'ready'>('loading');

  useEffect(() => {
    let active = true;
    fetchPartnerCafe(id).then((result) => {
      if (!active) return;
      setCafe(result.cafe);
      setPhotos(result.photos);
      setState(result.failed ? 'failed' : result.cafe ? 'ready' : 'missing');
    });
    return () => {
      active = false;
    };
  }, [id]);

  if (state === 'loading') return <ActivityIndicator color={colors.primary} style={styles.loading} />;
  if (!cafe) {
    return (
      <Text style={styles.missing}>
        {state === 'failed' ? '정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.' : '지금은 볼 수 없는 키즈카페예요.'}
      </Text>
    );
  }
  return <CafeDetail cafe={cafe} photoUrls={photos} />;
}

function CafeDetail({ cafe, photoUrls }: { cafe: PartnerCafe; photoUrls: Record<string, string> }) {
  const { width } = useWindowDimensions();
  const [photoIndex, setPhotoIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const today = seoulToday();
  const todayKey = seoulDayKey();
  const hours = parseHours(cafe.opening_hours);
  const prices = parsePrices(cafe.prices);
  const benefit = parseBenefit(cafe.benefit);
  const name = fullName(cafe);
  const area = placeName(cafe);
  const photos = cafe.photos.filter((p) => photoUrls[p]);
  const photoHeight = Math.min(Math.round(width * 0.75), 480);
  const hasPlay = cafe.has_infant_zone || cafe.play_facilities.length > 0;
  const maps = mapLinks(cafe);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(cafe.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const glance: [string, string][] = [
    ['이용 월령', formatAgeRange(cafe.min_months, cafe.max_months) || '-'],
    ['아이 기본 요금', formatWon(prices.child) || '-'],
    ['오늘 영업', formatDayHours(hours.days[todayKey])],
    ['주차', label(KIDS_CAFE_PARKING_LABELS, cafe.parking_type) || '-'],
    ['수유실', yesNo(cafe.has_nursing_room)],
  ];

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView>
        {/* 1. 사진 */}
        {photos.length ? (
          <View>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setPhotoIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
              {photos.map((path, i) => (
                <Image
                  key={path}
                  source={{ uri: photoUrls[path] }}
                  accessibilityLabel={`${name} 사진 ${i + 1}`}
                  resizeMode="cover"
                  style={{ width, height: photoHeight }}
                />
              ))}
            </ScrollView>
            {photos.length > 1 ? (
              <Text style={styles.pager}>
                {photoIndex + 1} / {photos.length}
              </Text>
            ) : null}
          </View>
        ) : (
          <CafeCover height={photoHeight} radius={0} />
        )}

        {cafe.notice ? <Text style={styles.notice}>{cafe.notice}</Text> : null}

        {/* 2. 핵심 정보 */}
        <View style={styles.head}>
          <Text style={styles.partnerBadge}>제휴 업체</Text>
          <Text accessibilityRole="header" style={styles.title}>{name}</Text>
          {area ? <Text style={styles.area}>{area}</Text> : null}
          {cafe.summary ? <Text style={styles.summary}>{cafe.summary}</Text> : null}
          <Text style={styles.small}>{KIDS_CAFE_NOTICES.partner}</Text>
        </View>

        {/* 3. 한눈에 보기 */}
        <View style={styles.glance}>
          {glance.map(([title, value]) => (
            <View key={title} style={styles.glanceItem}>
              <Text style={styles.glanceName}>{title}</Text>
              <Text style={styles.glanceValue}>{value}</Text>
            </View>
          ))}
        </View>

        {cafe.description ? (
          <Section title="소개">
            <Text style={styles.paragraph}>{cafe.description}</Text>
          </Section>
        ) : null}

        {/* 4. 맘픽 혜택 (기간 안에만) */}
        {isBenefitActive(benefit, today) ? (
          <Section title="맘픽 회원 혜택">
            <View style={styles.benefit}>
              <Text style={styles.benefitTitle}>{benefit.content}</Text>
              <Rows
                rows={[
                  ['기간', benefit.startsOn || benefit.endsOn ? `${benefit.startsOn || '지금'} ~ ${benefit.endsOn || '별도 안내 시까지'}` : ''],
                  ['사용 방법', benefit.howToUse],
                  ['제외 조건', benefit.exclusions],
                ]}
              />
            </View>
          </Section>
        ) : null}

        {/* 5. 요금 */}
        <Section title="요금">
          <Rows
            rows={[
              ['아이', formatWon(prices.child)],
              ['보호자', formatWon(prices.guardian)],
              ['기본 이용 시간', cafe.base_minutes ? `${cafe.base_minutes}분` : ''],
              ['추가 요금', prices.extra],
              ['참고', prices.note],
            ]}
          />
        </Section>

        {/* 6. 영업시간 */}
        <Section title="영업시간">
          <View style={styles.hours}>
            {WEEK_DAYS.map(({ key, label: day }) => (
              <View key={key} style={styles.hourRow}>
                <Text style={[styles.hourText, key === todayKey && styles.today]}>
                  {day}
                  {key === todayKey ? ' (오늘)' : ''}
                </Text>
                <Text style={[styles.hourText, key === todayKey && styles.today]}>{formatDayHours(hours.days[key])}</Text>
              </View>
            ))}
          </View>
          <Rows
            rows={[
              ['입장 마감', hours.lastEntry],
              ['휴무일', hours.closedNote],
            ]}
          />
        </Section>

        {/* 7. 이용 기준 */}
        <Section title="이용 기준">
          <Rows
            rows={[
              ['이용 월령', formatAgeRange(cafe.min_months, cafe.max_months)],
              ['키', cafe.height_rule],
              ['보호자 동반', cafe.guardian_rule],
              ['준비물', cafe.supplies],
            ]}
          />
        </Section>

        {/* 8. 놀이 공간 (선택) */}
        {hasPlay ? (
          <Section title="놀이 공간">
            {cafe.has_infant_zone ? <Text style={styles.strong}>영아 전용 공간이 있어요</Text> : null}
            {cafe.play_facilities.length ? (
              <View style={styles.chips}>
                {cafe.play_facilities.map((f) => (
                  <Text key={f} style={styles.chip}>{f}</Text>
                ))}
              </View>
            ) : null}
          </Section>
        ) : null}

        {/* 9. 편의시설 */}
        <Section title="편의시설">
          <Rows
            rows={[
              ['수유실', yesNo(cafe.has_nursing_room)],
              ['기저귀 교환대', yesNo(cafe.has_diaper_table)],
              ['유모차 보관', yesNo(cafe.has_stroller_storage)],
              ['주차', [label(KIDS_CAFE_PARKING_LABELS, cafe.parking_type), cafe.parking_note].filter(Boolean).join(' · ')],
            ]}
          />
        </Section>

        {/* 10·11. 음식, 단체 이용 (선택) */}
        {cafe.food_info ? (
          <Section title="음식">
            <Text style={styles.paragraph}>{cafe.food_info}</Text>
          </Section>
        ) : null}
        {cafe.party_info ? (
          <Section title="단체 이용">
            <Text style={styles.paragraph}>{cafe.party_info}</Text>
          </Section>
        ) : null}

        {/* 12. 안전 정보 */}
        <Section title="안전 정보">
          <Rows
            rows={[
              [
                '놀이시설 검사',
                `${label(KIDS_CAFE_INSPECTION_LABELS, cafe.inspection_status)}${
                  cafe.inspection_status === 'verified' && cafe.inspection_expires_at ? ` (${cafe.inspection_expires_at}까지)` : ''
                }`,
              ],
              ['보험 가입', label(KIDS_CAFE_INSURANCE_LABELS, cafe.insurance_status)],
              ['확인 날짜', cafe.verified_at ?? ''],
            ]}
          />
          <Text style={styles.small}>{KIDS_CAFE_NOTICES.safety}</Text>
        </Section>

        {/* 13. 위치 (지도 대신 주소 복사와 지도 앱 길찾기) */}
        <Section title="위치">
          <Text style={styles.paragraph}>{cafe.address}</Text>
          <View style={styles.mapButtons}>
            <OutlineLink title={copied ? '복사했어요' : '주소 복사'} onPress={copyAddress} />
            <OutlineLink title="카카오맵" onPress={() => Linking.openURL(maps.kakao)} />
            <OutlineLink title="네이버 지도" onPress={() => Linking.openURL(maps.naver)} />
          </View>
        </Section>

        {/* 14. 취소·환불 */}
        <Section title="취소·환불">
          {cafe.refund_info ? <Text style={styles.paragraph}>{cafe.refund_info}</Text> : null}
          {cafe.refund_url ? (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(cafe.refund_url)} hitSlop={6}>
              <Text style={styles.textLink}>업체 환불 규정 보기</Text>
            </Pressable>
          ) : null}
          <Text style={styles.small}>{KIDS_CAFE_NOTICES.role}</Text>
        </Section>

        {/* 15. 사업자 정보 */}
        <Section title="사업자 정보">
          <Rows
            rows={[
              ['상호', name],
              ['대표자', cafe.owner_name],
              ['사업자등록번호', cafe.business_number],
              ['주소', cafe.address],
              ['전화', cafe.phone],
            ]}
          />
        </Section>

        {/* 16. 안내 문구 */}
        <View style={[styles.section, styles.closing]}>
          <Text style={styles.small}>{KIDS_CAFE_NOTICES.role}</Text>
          <Text style={styles.small}>{KIDS_CAFE_NOTICES.visit}</Text>
          <Text style={styles.small}>정보 확인 날짜: {cafe.verified_at}</Text>
          <Pressable
            accessibilityRole="link"
            hitSlop={6}
            onPress={() =>
              Linking.openURL(`mailto:${KIDS_CAFE_CONTACT_EMAIL}?subject=${encodeURIComponent(`[잘못된 정보 신고] ${name}`)}`)
            }>
            <Text style={styles.reportLink}>잘못된 정보 신고</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* 화면 아래 고정 버튼: 예약 링크가 없으면 전화만 */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <View style={styles.bottomInner}>
          {cafe.booking_url ? (
            <Pressable
              accessibilityRole="link"
              accessibilityHint="업체 예약 페이지가 열려요"
              onPress={() => openBooking(cafe)}
              style={({ pressed }) => [styles.action, styles.primaryAction, styles.bookAction, pressed && styles.pressed]}>
              <Text style={styles.primaryLabel}>업체에서 예약하기</Text>
            </Pressable>
          ) : null}
          {cafe.phone ? (
            <Pressable
              accessibilityRole="link"
              accessibilityHint={`${cafe.phone}로 전화해요`}
              onPress={() => callCafe(cafe)}
              style={({ pressed }) => [styles.action, cafe.booking_url ? styles.secondaryAction : styles.primaryAction, pressed && styles.pressed]}>
              <Text style={cafe.booking_url ? styles.secondaryLabel : styles.primaryLabel}>전화하기</Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  loading: {
    marginTop: 48,
  },
  missing: {
    padding: 32,
    fontSize: 16,
    textAlign: 'center',
    color: muted,
  },
  pressed: {
    opacity: 0.8,
  },
  pager: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
    fontSize: 13,
    color: '#FFFFFF',
  },
  notice: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFF6E0',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    color: '#7A4B00',
  },
  head: {
    gap: 4,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  partnerBadge: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.primarySoft,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: '#AC3845',
  },
  title: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 32,
    color: colors.text,
  },
  area: {
    fontSize: 15,
    lineHeight: 22,
    color: muted,
  },
  summary: {
    marginTop: 4,
    fontSize: 17,
    lineHeight: 26,
    color: colors.text,
  },
  small: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 21,
    color: muted,
  },
  glance: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  glanceItem: {
    flexGrow: 1,
    flexBasis: '40%',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  glanceName: {
    fontSize: 13,
    color: muted,
  },
  glanceValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  section: {
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderTopWidth: 8,
    borderTopColor: '#F4F1EE',
  },
  sectionTitle: {
    marginBottom: 4,
    fontSize: 19,
    fontWeight: '800',
    color: colors.text,
  },
  paragraph: {
    fontSize: 16,
    lineHeight: 25,
    color: colors.text,
  },
  strong: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  rows: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  rowName: {
    width: 108,
    fontSize: 15,
    lineHeight: 23,
    color: muted,
  },
  rowValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    lineHeight: 23,
    color: colors.text,
  },
  benefit: {
    gap: 10,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F6B8BD',
    backgroundColor: colors.primarySoft,
  },
  benefitTitle: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 25,
    color: '#AC3845',
  },
  hours: {
    gap: 4,
  },
  hourRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  hourText: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.text,
  },
  today: {
    fontWeight: '800',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: '#F4F1EE',
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  mapButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  outline: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outlineLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  textLink: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  closing: {
    gap: 2,
    paddingBottom: 32,
  },
  reportLink: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    textDecorationLine: 'underline',
  },
  bottomBar: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  bottomInner: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  action: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  bookAction: {
    flex: 1.4,
  },
  primaryAction: {
    backgroundColor: colors.primary,
  },
  secondaryAction: {
    borderWidth: 1,
    borderColor: colors.border,
  },
  primaryLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
});

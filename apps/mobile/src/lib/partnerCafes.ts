import {
  isBenefitActive,
  isKidsCafeOpen,
  KIDS_CAFE_PHOTO_BUCKET,
  parseBenefit,
  seoulToday,
  type KidsCafe as KidsCafeRow,
} from '@mompick/shared';
import { Linking } from 'react-native';

import { supabase } from '@/lib/supabase';

// 맘픽 제휴 키즈카페: 판매자 웹으로 입점 신청해 운영팀이 공개한 곳 (서울형 키즈카페 목록과 따로 둔다)
export type PartnerCafe = KidsCafeRow & { neighborhood: { sigungu: string; dong: string } | null };

const COLUMNS = '*, neighborhood:neighborhoods(sigungu, dong)';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const fullName = (cafe: Pick<PartnerCafe, 'name' | 'branch_name'>) => `${cafe.name} ${cafe.branch_name}`.trim();
export const placeName = (cafe: PartnerCafe) => (cafe.neighborhood ? `${cafe.neighborhood.sigungu} ${cafe.neighborhood.dong}` : '');
export const hasActiveBenefit = (cafe: PartnerCafe, today = seoulToday()) => isBenefitActive(parseBenefit(cafe.benefit), today);

// 부모에게 보이는 곳만 남긴다. DB 규칙이 이미 걸러 주지만, 업체 담당자·운영자로 로그인하면 공개 전 신청서도 읽히므로 한 번 더 거른다.
const isListed = (cafe: PartnerCafe, today: string) => isKidsCafeOpen(cafe, 'active', today);

// 사진은 비공개 저장소라 1시간짜리 주소를 받아 쓴다 (공개된 키즈카페에 실린 사진만 받을 수 있다)
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(KIDS_CAFE_PHOTO_BUCKET).createSignedUrls(paths, 3600);
  if (error) return {};
  const urls: Record<string, string> = {};
  for (const item of data) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
  return urls;
}

// 공개된 제휴 키즈카페 (최근 공개 순) + 대표 사진 주소
export async function fetchPartnerCafes() {
  const { data, error } = await supabase
    .from('kids_cafes')
    .select(COLUMNS)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .returns<PartnerCafe[]>();
  if (error) return { cafes: [] as PartnerCafe[], covers: {} as Record<string, string>, failed: true };
  const today = seoulToday();
  const cafes = (data ?? []).filter((c) => isListed(c, today));
  const covers = await photoUrls(cafes.map((c) => c.photos[0]).filter(Boolean));
  return { cafes, covers, failed: false };
}

export async function fetchPartnerCafe(id: string) {
  if (!UUID.test(id)) return { cafe: null, photos: {} as Record<string, string>, failed: false };
  const { data, error } = await supabase.from('kids_cafes').select(COLUMNS).eq('id', id).maybeSingle().returns<PartnerCafe | null>();
  if (error) return { cafe: null, photos: {} as Record<string, string>, failed: true };
  const cafe = data && isListed(data, seoulToday()) ? data : null;
  return { cafe, photos: cafe ? await photoUrls(cafe.photos) : {}, failed: false };
}

export function matchesPartnerCafe(cafe: PartnerCafe, query: string) {
  const q = query.trim();
  return !q || [fullName(cafe), placeName(cafe), cafe.address, cafe.summary].join(' ').includes(q);
}

// 이용 월령 필터: 아이 월령이 이용 범위 안에 드는 곳
export type AgeChoice = { key: string; label: string; min: number; max: number };

export const AGE_CHOICES: AgeChoice[] = [
  { key: '0-6', label: '0~6개월', min: 0, max: 6 },
  { key: '7-12', label: '7~12개월', min: 7, max: 12 },
  { key: '13-24', label: '13~24개월', min: 13, max: 24 },
  { key: '25-36', label: '25~36개월', min: 25, max: 36 },
  { key: '37+', label: '3세 이후', min: 37, max: 168 },
];

export function fitsAge(cafe: PartnerCafe, age: AgeChoice) {
  return cafe.min_months !== null && cafe.max_months !== null && cafe.min_months <= age.max && cafe.max_months >= age.min;
}

export type Position = { latitude: number; longitude: number };

// 두 위치 사이 거리(km)
export function distanceKm(from: Position, cafe: Pick<PartnerCafe, 'latitude' | 'longitude'>): number | null {
  if (cafe.latitude === null || cafe.longitude === null) return null;
  const rad = Math.PI / 180;
  const dLat = (cafe.latitude - from.latitude) * rad;
  const dLng = (cafe.longitude - from.longitude) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(from.latitude * rad) * Math.cos(cafe.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export const formatDistance = (km: number) => (km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`);

// 가까운 순 정렬에만 쓴다. 위치는 이 기기 안에서만 계산하고 저장하지 않는다.
export async function currentPosition(): Promise<Position> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) throw new Error('이 브라우저에서는 위치를 쓸 수 없어요.');
  const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, maximumAge: 5 * 60 * 1000, timeout: 10000 }),
  );
  return { latitude: coords.latitude, longitude: coords.longitude };
}

// 예약·전화·길찾기는 업체와 지도 앱으로 연결한다 (맘픽은 예약·결제를 하지 않는다)
export const openBooking = (cafe: PartnerCafe) => Linking.openURL(cafe.booking_url);
export const callCafe = (cafe: PartnerCafe) => Linking.openURL(`tel:${cafe.phone}`);
export const mapLinks = (cafe: PartnerCafe) => {
  const query = encodeURIComponent(cafe.address || fullName(cafe));
  return { kakao: `https://map.kakao.com/link/search/${query}`, naver: `https://map.naver.com/p/search/${query}` };
};

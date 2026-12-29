import { Linking } from 'react-native';

import data from '@/lib/seoulKidsCafes.json';

// 서울형 키즈카페: 서울시 공개 자료에서 모은 고정 목록 (연령은 연 나이, 정원은 개인 정원)
export type KidsCafe = {
  name: string;
  title: string;
  district: string;
  dong: string;
  street: string;
  minAge: number;
  maxAge: number;
  capacity: number;
  phone: string;
  source: string;
};

export const kidsCafes: KidsCafe[] = data;

export const cafeDistricts = [...new Set(kidsCafes.map((c) => c.district))].sort((a, b) => a.localeCompare(b, 'ko'));

export const fromBirth = (cafe: KidsCafe) => cafe.minAge === 0;
export const isCityRun = (cafe: KidsCafe) => cafe.title.startsWith('시립');

// '관악구 은천동점' → '은천동점' (시립 지점은 그대로)
export const shortName = (cafe: KidsCafe) => cafe.title.replace(/^\S+구 /, '');

// 어린 연령부터: 시작 연령 → 끝 연령 → 이름
export function byYoungest(a: KidsCafe, b: KidsCafe) {
  return a.minAge - b.minAge || a.maxAge - b.maxAge || a.title.localeCompare(b.title, 'ko');
}

export function matchesCafe(cafe: KidsCafe, query: string) {
  const q = query.trim();
  return !q || [cafe.title, cafe.district, cafe.dong, cafe.street].join(' ').includes(q);
}

// 영아(3세까지) 위주 지점은 분홍, 나머지는 베이지로 나눈다
export function ageTone(cafe: KidsCafe) {
  return cafe.maxAge <= 3 ? { background: '#FDECEE', text: '#AC3845' } : { background: '#F6F1EC', text: '#4A403B' };
}

// 예약은 맘픽이 아니라 서울시 사이트에서 한다
export const openReservation = (cafe: KidsCafe) => Linking.openURL(cafe.source);

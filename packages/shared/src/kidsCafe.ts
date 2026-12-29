// 키즈카페 입점: 판매자 웹(신청·미리보기), 관리자 웹(검토), 구매자 웹(목록·상세)이 함께 쓰는 규칙
// DB 의 jsonb 칸(영업시간·요금·혜택)은 업체가 채우므로 모양이 어긋나도 화면이 깨지지 않게 읽는다.
import type { Json, Tables } from './database.types';

export type KidsCafe = Tables<'kids_cafes'>;

// 입점 문의·잘못된 정보 신고를 받는 맘픽 운영팀 메일 (대표 페이지 제휴 문의와 같은 주소)
export const KIDS_CAFE_CONTACT_EMAIL = 'mompik2026@gmail.com';

export const KIDS_CAFE_PHOTO_BUCKET = 'kids-cafe-photos';
export const KIDS_CAFE_DOCUMENT_BUCKET = 'kids-cafe-documents';
export const KIDS_CAFE_MIN_PHOTOS = 3;
export const KIDS_CAFE_MAX_PHOTOS = 8;

// 상세 페이지·미리보기에 그대로 쓰는 안내 문구
export const KIDS_CAFE_NOTICES = {
  partner: '맘픽과 서로 홍보하는 제휴 업체입니다.',
  role: '맘픽은 업체 정보를 소개합니다. 예약·결제·환불은 해당 업체가 담당합니다.',
  safety: '업체가 제출한 서류를 기준으로 표시하며, 시설의 안전을 보증하지 않습니다.',
  visit: '요금과 영업시간은 바뀔 수 있으니 방문 전 업체에 확인해 주세요.',
} as const;

export const WEEK_DAYS = [
  { key: 'mon', label: '월' },
  { key: 'tue', label: '화' },
  { key: 'wed', label: '수' },
  { key: 'thu', label: '목' },
  { key: 'fri', label: '금' },
  { key: 'sat', label: '토' },
  { key: 'sun', label: '일' },
] as const;

export type DayKey = (typeof WEEK_DAYS)[number]['key'];
export type DayHours = { open: string; close: string } | null;
export type OpeningHours = { days: Record<DayKey, DayHours>; lastEntry: string; closedNote: string };
export type Prices = { child: number | null; guardian: number | null; extra: string; note: string };
export type Benefit = { content: string; startsOn: string; endsOn: string; howToUse: string; exclusions: string };

type JsonObject = { [key: string]: Json | undefined };

function asObject(value: Json | null | undefined): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asText(value: Json | undefined): string {
  return typeof value === 'string' ? value : '';
}

function asWon(value: Json | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseHours(value: Json | null | undefined): OpeningHours {
  const raw = asObject(value);
  const days = {} as Record<DayKey, DayHours>;
  for (const { key } of WEEK_DAYS) {
    const day = asObject(raw[key]);
    const open = asText(day.open);
    const close = asText(day.close);
    days[key] = TIME.test(open) && TIME.test(close) ? { open, close } : null;
  }
  return { days, lastEntry: asText(raw.last_entry), closedNote: asText(raw.closed_note) };
}

export function hoursToJson(hours: OpeningHours): Json {
  const json: JsonObject = { last_entry: hours.lastEntry.trim(), closed_note: hours.closedNote.trim() };
  for (const { key } of WEEK_DAYS) json[key] = hours.days[key];
  return json;
}

export function parsePrices(value: Json | null | undefined): Prices {
  const raw = asObject(value);
  return { child: asWon(raw.child), guardian: asWon(raw.guardian), extra: asText(raw.extra), note: asText(raw.note) };
}

export function pricesToJson(prices: Prices): Json {
  return { child: prices.child, guardian: prices.guardian, extra: prices.extra.trim(), note: prices.note.trim() };
}

export function parseBenefit(value: Json | null | undefined): Benefit | null {
  if (value === null || value === undefined) return null;
  const raw = asObject(value);
  const benefit = {
    content: asText(raw.content),
    startsOn: asText(raw.starts_on),
    endsOn: asText(raw.ends_on),
    howToUse: asText(raw.how_to_use),
    exclusions: asText(raw.exclusions),
  };
  return benefit.content ? benefit : null;
}

export function benefitToJson(benefit: Benefit | null): Json | null {
  if (!benefit || !benefit.content.trim()) return null;
  return {
    content: benefit.content.trim(),
    starts_on: benefit.startsOn,
    ends_on: benefit.endsOn,
    how_to_use: benefit.howToUse.trim(),
    exclusions: benefit.exclusions.trim(),
  };
}

// 한국 날짜 (YYYY-MM-DD). DB 의 공개 조건과 같은 기준
export function seoulToday(now = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// 오늘 요일 (한국 시간 기준)
export function seoulDayKey(now = new Date()): DayKey {
  const index = new Date(now.getTime() + 9 * 60 * 60 * 1000).getUTCDay(); // 0 = 일요일
  return WEEK_DAYS[(index + 6) % 7].key;
}

// 두 날짜(YYYY-MM-DD) 사이의 날 수. to 가 지났으면 음수
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000));
}

// 혜택 기간이 끝났거나 아직 시작 전이면 숨긴다
export function isBenefitActive(benefit: Benefit | null, today = seoulToday()): benefit is Benefit {
  if (!benefit) return false;
  if (benefit.startsOn && benefit.startsOn > today) return false;
  if (benefit.endsOn && benefit.endsOn < today) return false;
  return true;
}

export function formatDayHours(day: DayHours): string {
  return day ? `${day.open}~${day.close}` : '휴무';
}

export function formatWon(value: number | null): string {
  if (value === null) return '';
  return value === 0 ? '무료' : `${value.toLocaleString('ko-KR')}원`;
}

function formatMonth(months: number): string {
  if (months < 24 || months % 12 !== 0) return `${months}개월`;
  return `${months / 12}세`;
}

export function formatAgeRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return '';
  return `${formatMonth(min)}~${formatMonth(max)}`;
}

// 카드에 보여 줄 주요 특징 (최대 3개)
export function kidsCafeFeatures(cafe: Pick<KidsCafe, 'has_infant_zone' | 'has_nursing_room' | 'parking_type' | 'has_diaper_table' | 'has_stroller_storage'>): string[] {
  const list: string[] = [];
  if (cafe.has_infant_zone) list.push('영아 공간');
  if (cafe.has_nursing_room) list.push('수유실');
  if (cafe.parking_type === 'free') list.push('무료 주차');
  if (cafe.has_diaper_table) list.push('기저귀 교환대');
  if (cafe.has_stroller_storage) list.push('유모차 보관');
  return list.slice(0, 3);
}

// DB 공개 조건(kids_cafe_is_open)과 같은 규칙
export function isKidsCafeOpen(
  cafe: Pick<KidsCafe, 'status' | 'inspection_status' | 'inspection_expires_at' | 'insurance_status' | 'insurance_expires_at'>,
  sellerStatus: string,
  today = seoulToday(),
): boolean {
  const inspectionOk =
    cafe.inspection_status === 'not_applicable' ||
    (cafe.inspection_status === 'verified' && !!cafe.inspection_expires_at && cafe.inspection_expires_at >= today);
  const insuranceOk = cafe.insurance_status === 'verified' && !!cafe.insurance_expires_at && cafe.insurance_expires_at >= today;
  return cafe.status === 'published' && inspectionOk && insuranceOk && sellerStatus === 'active';
}

export type KidsCafeContact = { manager_name: string; manager_phone: string; manager_email: string };

// 제출 전에 비어 있는 필수 항목 (DB 의 submit_kids_cafe 와 같은 순서·같은 이름)
export function missingKidsCafeItems(cafe: KidsCafe, contact: KidsCafeContact | null): string[] {
  const hours = parseHours(cafe.opening_hours);
  const checks: [boolean, string][] = [
    [!cafe.summary, '한 줄 소개'],
    [!cafe.neighborhood_code, '동네'],
    [!cafe.address, '주소'],
    [!cafe.phone, '업체 전화번호'],
    [cafe.photos.length < KIDS_CAFE_MIN_PHOTOS, `사진(${KIDS_CAFE_MIN_PHOTOS}장 이상)`],
    [cafe.min_months === null || cafe.max_months === null, '이용 월령'],
    [parsePrices(cafe.prices).child === null, '아이 기본 요금'],
    [cafe.base_minutes === null, '기본 이용 시간'],
    [!WEEK_DAYS.some(({ key }) => hours.days[key]), '영업시간'],
    [!cafe.guardian_rule, '보호자 동반 기준'],
    [!cafe.parking_type, '주차'],
    [!cafe.refund_info && !cafe.refund_url, '취소·환불 규정'],
    [!cafe.owner_name, '대표자명'],
    [!cafe.business_number, '사업자등록번호'],
    [!contact?.manager_name || !contact.manager_phone || !contact.manager_email, '담당자 연락처'],
  ];
  return checks.filter(([missing]) => missing).map(([, name]) => name);
}

// 만료일을 공개 조건에 쓰는 서류
export const KIDS_CAFE_EXPIRY_DOCUMENTS: readonly string[] = ['inspection_certificate', 'insurance_policy'];
// 안전검사·보험 만료 며칠 전부터 새 서류를 요청하는지, 요금·영업시간을 며칠마다 다시 확인하는지 (운영 규칙)
export const KIDS_CAFE_EXPIRY_NOTICE_DAYS = 30;
export const KIDS_CAFE_RECHECK_DAYS = 90;

// 입점 확정 후 내야 하는 서류 (놀이시설·음식 판매 여부에 따라)
export function requiredKidsCafeDocuments(cafe: Pick<KidsCafe, 'play_facilities' | 'food_info'>): string[] {
  const kinds = ['business_registration', 'business_report', 'insurance_policy'];
  if (cafe.play_facilities.length) kinds.splice(2, 0, 'inspection_certificate');
  if (cafe.food_info) kinds.push('food_permit');
  return kinds;
}

export type KidsCafeStage ='draft' | 'reviewing' | 'rejected' | 'approved' | 'published' | 'expired' | 'hidden' | 'suspended';

// 업체 상태와 신청서 상태를 합쳐 지금 단계를 하나로 보여 준다
export function kidsCafeStage(
  cafe: Pick<KidsCafe, 'status' | 'inspection_status' | 'inspection_expires_at' | 'insurance_status' | 'insurance_expires_at'>,
  sellerStatus: string,
  today = seoulToday(),
): KidsCafeStage {
  if (sellerStatus === 'suspended') return 'suspended';
  if (cafe.status === 'draft') return 'draft';
  if (cafe.status === 'hidden') return 'hidden';
  if (cafe.status === 'published') return isKidsCafeOpen(cafe, sellerStatus, today) ? 'published' : 'expired';
  if (sellerStatus === 'rejected') return 'rejected';
  return sellerStatus === 'active' ? 'approved' : 'reviewing';
}

export const KIDS_CAFE_STAGE_LABELS: Record<KidsCafeStage, string> = {
  draft: '작성 중',
  reviewing: '신청 완료 · 검토 중',
  rejected: '보완 필요',
  approved: '입점 확정 · 공개 준비',
  published: '공개 중',
  expired: '서류 만료로 잠시 숨김',
  hidden: '숨김',
  suspended: '정지',
};

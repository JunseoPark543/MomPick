import {
  benefitToJson,
  hoursToJson,
  parseBenefit,
  parseHours,
  parsePrices,
  pricesToJson,
  WEEK_DAYS,
  type Benefit,
  type KidsCafe,
  type OpeningHours,
  type TablesUpdate,
} from "@mompick/shared";

// 신청서 입력값. 숫자 칸은 비워 둘 수 있게 글자로 들고 있다가 저장할 때 바꾼다.
export type CafeForm = {
  name: string;
  branch_name: string;
  summary: string;
  description: string;
  neighborhood_code: string;
  address: string;
  phone: string;
  booking_url: string;
  hours: OpeningHours;
  child_price: string;
  guardian_price: string;
  price_extra: string;
  price_note: string;
  base_minutes: string;
  min_months: string;
  max_months: string;
  height_rule: string;
  guardian_rule: string;
  supplies: string;
  has_infant_zone: boolean;
  has_nursing_room: boolean;
  has_diaper_table: boolean;
  has_stroller_storage: boolean;
  parking_type: string;
  parking_note: string;
  play_facilities: string;
  food_info: string;
  party_info: string;
  benefit_on: boolean;
  benefit: Benefit;
  refund_info: string;
  refund_url: string;
  owner_name: string;
  business_number: string;
};

export type SetForm = (patch: Partial<CafeForm>) => void;

export type StepProps = { form: CafeForm; set: SetForm; disabled: boolean };

const EMPTY_BENEFIT: Benefit = { content: "", startsOn: "", endsOn: "", howToUse: "", exclusions: "" };

const numberText = (value: number | null) => (value === null ? "" : String(value));

export function fromCafe(cafe: KidsCafe): CafeForm {
  const prices = parsePrices(cafe.prices);
  const benefit = parseBenefit(cafe.benefit);
  return {
    name: cafe.name,
    branch_name: cafe.branch_name,
    summary: cafe.summary,
    description: cafe.description,
    neighborhood_code: cafe.neighborhood_code ?? "",
    address: cafe.address,
    phone: cafe.phone,
    booking_url: cafe.booking_url,
    hours: parseHours(cafe.opening_hours),
    child_price: numberText(prices.child),
    guardian_price: numberText(prices.guardian),
    price_extra: prices.extra,
    price_note: prices.note,
    base_minutes: numberText(cafe.base_minutes),
    min_months: numberText(cafe.min_months),
    max_months: numberText(cafe.max_months),
    height_rule: cafe.height_rule,
    guardian_rule: cafe.guardian_rule,
    supplies: cafe.supplies,
    has_infant_zone: cafe.has_infant_zone,
    has_nursing_room: cafe.has_nursing_room,
    has_diaper_table: cafe.has_diaper_table,
    has_stroller_storage: cafe.has_stroller_storage,
    parking_type: cafe.parking_type ?? "",
    parking_note: cafe.parking_note,
    play_facilities: cafe.play_facilities.join(", "),
    food_info: cafe.food_info,
    party_info: cafe.party_info,
    benefit_on: benefit !== null,
    benefit: benefit ?? EMPTY_BENEFIT,
    refund_info: cafe.refund_info,
    refund_url: cafe.refund_url,
    owner_name: cafe.owner_name,
    business_number: cafe.business_number,
  };
}

function toInt(value: string): number | null {
  const text = value.replace(/,/g, "").trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isInteger(n) ? n : NaN;
}

const URL_PATTERN = /^https?:\/\/\S+$/i;

export function splitFacilities(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))].slice(0, 12).map((s) => s.slice(0, 20));
}

// 저장 전 확인. 문제가 있으면 안내 문구, 없으면 DB 에 보낼 값
export function toUpdate(form: CafeForm): { error: string } | { values: TablesUpdate<"kids_cafes"> } {
  const name = form.name.trim();
  if (name.length < 2) return { error: "상호를 2자 이상 적어 주세요." };
  if (form.booking_url.trim() && !URL_PATTERN.test(form.booking_url.trim())) {
    return { error: "예약 링크는 https:// 로 시작하는 주소로 적어 주세요." };
  }
  if (form.refund_url.trim() && !URL_PATTERN.test(form.refund_url.trim())) {
    return { error: "환불 규정 링크는 https:// 로 시작하는 주소로 적어 주세요." };
  }
  if (form.business_number && !/^\d{3}-\d{2}-\d{5}$/.test(form.business_number)) {
    return { error: "사업자등록번호 10자리를 확인해 주세요." };
  }
  const child = toInt(form.child_price);
  const guardian = toInt(form.guardian_price);
  if (Number.isNaN(child) || (child !== null && child < 0)) return { error: "아이 기본 요금을 숫자로 적어 주세요." };
  if (Number.isNaN(guardian) || (guardian !== null && guardian < 0)) return { error: "보호자 요금을 숫자로 적어 주세요." };
  const baseMinutes = toInt(form.base_minutes);
  if (Number.isNaN(baseMinutes) || (baseMinutes !== null && (baseMinutes < 10 || baseMinutes > 720))) {
    return { error: "기본 이용 시간은 10분에서 720분 사이로 적어 주세요." };
  }
  const minMonths = toInt(form.min_months);
  const maxMonths = toInt(form.max_months);
  for (const m of [minMonths, maxMonths]) {
    if (Number.isNaN(m) || (m !== null && (m < 0 || m > 168))) return { error: "이용 월령은 0~168개월 사이로 적어 주세요." };
  }
  if (minMonths !== null && maxMonths !== null && minMonths > maxMonths) {
    return { error: "이용 월령의 시작이 끝보다 클 수 없어요." };
  }
  for (const { key, label } of WEEK_DAYS) {
    const day = form.hours.days[key];
    if (day && (!day.open || !day.close)) return { error: `${label}요일 여는 시간과 닫는 시간을 모두 적어 주세요.` };
  }
  const benefit = form.benefit_on ? form.benefit : null;
  if (benefit) {
    if (!benefit.content.trim()) return { error: "맘픽 혜택 내용을 적어 주세요. 혜택이 없으면 '혜택 없음'을 골라 주세요." };
    if (benefit.startsOn && benefit.endsOn && benefit.startsOn > benefit.endsOn) {
      return { error: "혜택 시작일이 종료일보다 늦어요." };
    }
  }

  return {
    values: {
      name,
      branch_name: form.branch_name.trim(),
      summary: form.summary.trim(),
      description: form.description.trim(),
      neighborhood_code: form.neighborhood_code || null,
      address: form.address.trim(),
      phone: form.phone.trim(),
      booking_url: form.booking_url.trim(),
      opening_hours: hoursToJson(form.hours) ?? {},
      prices: pricesToJson({ child, guardian, extra: form.price_extra, note: form.price_note }) ?? {},
      base_minutes: baseMinutes,
      min_months: minMonths,
      max_months: maxMonths,
      height_rule: form.height_rule.trim(),
      guardian_rule: form.guardian_rule.trim(),
      supplies: form.supplies.trim(),
      has_infant_zone: form.has_infant_zone,
      has_nursing_room: form.has_nursing_room,
      has_diaper_table: form.has_diaper_table,
      has_stroller_storage: form.has_stroller_storage,
      parking_type: form.parking_type || null,
      parking_note: form.parking_note.trim(),
      play_facilities: splitFacilities(form.play_facilities),
      food_info: form.food_info.trim(),
      party_info: form.party_info.trim(),
      benefit: benefitToJson(benefit),
      refund_info: form.refund_info.trim(),
      refund_url: form.refund_url.trim(),
      owner_name: form.owner_name.trim(),
      business_number: form.business_number,
    },
  };
}

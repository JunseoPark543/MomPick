"use client";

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
  type KidsCafe,
} from "@mompick/shared";
import { useState, type ReactNode } from "react";

type Place = { sigungu: string; dong: string } | null;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t-8 border-background px-5 py-5">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  const visible = rows.filter(([, value]) => value !== "" && value !== null && value !== undefined);
  return (
    <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-2 text-[15px] leading-6">
      {visible.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted">{name}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const yesNo = (value: boolean) => (value ? "있음" : "없음");

// 부모가 보는 키즈카페 상세 화면 (판매자 웹 미리보기). 비어 있는 선택 항목은 영역째 숨긴다.
export default function CafePreview({ cafe, place, photoUrls }: { cafe: KidsCafe; place: Place; photoUrls: Record<string, string> }) {
  const [copied, setCopied] = useState(false);
  const today = seoulToday();
  const hours = parseHours(cafe.opening_hours);
  const prices = parsePrices(cafe.prices);
  const benefit = parseBenefit(cafe.benefit);
  const todayKey = seoulDayKey();
  const fullName = `${cafe.name} ${cafe.branch_name}`.trim();
  const area = place ? `${place.sigungu} ${place.dong}` : "";
  const photos = cafe.photos.filter((p) => photoUrls[p]);
  const hasPlay = cafe.has_infant_zone || cafe.play_facilities.length > 0;
  const mapQuery = encodeURIComponent(cafe.address || fullName);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(cafe.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="relative mx-auto w-full max-w-[430px] overflow-hidden rounded-[28px] border border-line bg-white shadow-sm">
      {/* 1. 사진 */}
      {photos.length ? (
        <div className="flex snap-x snap-mandatory overflow-x-auto">
          {photos.map((p, i) => (
            <div key={p} className="relative aspect-[4/3] w-full shrink-0 snap-center bg-background">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrls[p]} alt={`${fullName} 사진 ${i + 1}`} className="h-full w-full object-cover" />
              <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">
                {i + 1} / {photos.length}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-background text-muted">사진을 올리면 여기에 보여요</div>
      )}

      {cafe.notice ? <p className="bg-amber-50 px-5 py-3 text-[15px] font-semibold text-amber-900">{cafe.notice}</p> : null}

      {/* 2. 핵심 정보 */}
      <div className="px-5 pb-5 pt-4">
        <span className="inline-block rounded-md bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">제휴 업체</span>
        <h1 className="mt-2 text-2xl font-bold leading-tight">{fullName}</h1>
        {area ? <p className="mt-1 text-[15px] text-muted">{area}</p> : null}
        {cafe.summary ? <p className="mt-2 text-[16px] leading-7">{cafe.summary}</p> : null}
        <p className="mt-2 text-sm text-muted">{KIDS_CAFE_NOTICES.partner}</p>
      </div>

      {/* 3. 한눈에 보기 */}
      <div className="mx-5 mb-5 grid grid-cols-2 gap-2">
        {[
          ["이용 월령", formatAgeRange(cafe.min_months, cafe.max_months) || "-"],
          ["아이 기본 요금", formatWon(prices.child) || "-"],
          ["오늘 영업", formatDayHours(hours.days[todayKey])],
          ["주차", label(KIDS_CAFE_PARKING_LABELS, cafe.parking_type) || "-"],
          ["수유실", yesNo(cafe.has_nursing_room)],
        ].map(([name, value]) => (
          <div key={name} className="rounded-xl bg-background px-3 py-2.5">
            <p className="text-xs text-muted">{name}</p>
            <p className="mt-0.5 font-bold">{value}</p>
          </div>
        ))}
      </div>

      {cafe.description ? (
        <Section title="소개">
          <p className="whitespace-pre-line text-[15px] leading-7">{cafe.description}</p>
        </Section>
      ) : null}

      {/* 4. 맘픽 혜택 (기간 안에만) */}
      {isBenefitActive(benefit, today) ? (
        <Section title="맘픽 회원 혜택">
          <div className="rounded-xl border border-brand/40 bg-brand-soft p-4">
            <p className="font-bold text-brand">{benefit.content}</p>
            <div className="mt-2">
              <Rows
                rows={[
                  ["기간", benefit.startsOn || benefit.endsOn ? `${benefit.startsOn || "지금"} ~ ${benefit.endsOn || "별도 안내 시까지"}` : ""],
                  ["사용 방법", benefit.howToUse],
                  ["제외 조건", benefit.exclusions],
                ]}
              />
            </div>
          </div>
        </Section>
      ) : null}

      {/* 5. 요금 */}
      <Section title="요금">
        <Rows
          rows={[
            ["아이", formatWon(prices.child)],
            ["보호자", formatWon(prices.guardian)],
            ["기본 이용 시간", cafe.base_minutes ? `${cafe.base_minutes}분` : ""],
            ["추가 요금", prices.extra],
            ["참고", prices.note],
          ]}
        />
      </Section>

      {/* 6. 영업시간 */}
      <Section title="영업시간">
        <ul className="space-y-1 text-[15px]">
          {WEEK_DAYS.map(({ key, label: day }) => (
            <li key={key} className={`flex justify-between ${key === todayKey ? "font-bold" : ""}`}>
              <span>
                {day}
                {key === todayKey ? " (오늘)" : ""}
              </span>
              <span>{formatDayHours(hours.days[key])}</span>
            </li>
          ))}
        </ul>
        {hours.lastEntry || hours.closedNote ? (
          <div className="mt-3">
            <Rows
              rows={[
                ["입장 마감", hours.lastEntry],
                ["휴무일", hours.closedNote],
              ]}
            />
          </div>
        ) : null}
      </Section>

      {/* 7. 이용 기준 */}
      <Section title="이용 기준">
        <Rows
          rows={[
            ["이용 월령", formatAgeRange(cafe.min_months, cafe.max_months)],
            ["키", cafe.height_rule],
            ["보호자 동반", cafe.guardian_rule],
            ["준비물", cafe.supplies],
          ]}
        />
      </Section>

      {/* 8. 놀이 공간 (선택) */}
      {hasPlay ? (
        <Section title="놀이 공간">
          {cafe.has_infant_zone ? <p className="mb-2 text-[15px] font-semibold">영아 전용 공간이 있어요</p> : null}
          {cafe.play_facilities.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {cafe.play_facilities.map((f) => (
                <li key={f} className="rounded-full bg-background px-3 py-1 text-sm">
                  {f}
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      {/* 9. 편의시설 */}
      <Section title="편의시설">
        <Rows
          rows={[
            ["수유실", yesNo(cafe.has_nursing_room)],
            ["기저귀 교환대", yesNo(cafe.has_diaper_table)],
            ["유모차 보관", yesNo(cafe.has_stroller_storage)],
            ["주차", [label(KIDS_CAFE_PARKING_LABELS, cafe.parking_type), cafe.parking_note].filter(Boolean).join(" · ")],
          ]}
        />
      </Section>

      {/* 10·11. 음식, 단체 이용 (선택) */}
      {cafe.food_info ? (
        <Section title="음식">
          <p className="whitespace-pre-line text-[15px] leading-7">{cafe.food_info}</p>
        </Section>
      ) : null}
      {cafe.party_info ? (
        <Section title="단체 이용">
          <p className="whitespace-pre-line text-[15px] leading-7">{cafe.party_info}</p>
        </Section>
      ) : null}

      {/* 12. 안전 정보 */}
      <Section title="안전 정보">
        <Rows
          rows={[
            [
              "놀이시설 검사",
              `${label(KIDS_CAFE_INSPECTION_LABELS, cafe.inspection_status)}${
                cafe.inspection_status === "verified" && cafe.inspection_expires_at ? ` (${cafe.inspection_expires_at}까지)` : ""
              }`,
            ],
            ["보험 가입", label(KIDS_CAFE_INSURANCE_LABELS, cafe.insurance_status)],
            ["확인 날짜", cafe.verified_at ?? "확인 전"],
          ]}
        />
        <p className="mt-3 text-sm text-muted">{KIDS_CAFE_NOTICES.safety}</p>
      </Section>

      {/* 13. 위치 */}
      <Section title="위치">
        <p className="text-[15px] leading-6">{cafe.address || "주소를 적으면 여기에 보여요"}</p>
        {cafe.address ? (
          <div className="mt-3 grid grid-cols-3 gap-2 text-sm font-semibold">
            <button type="button" onClick={copyAddress} className="min-h-11 rounded-xl border border-line">
              {copied ? "복사했어요" : "주소 복사"}
            </button>
            <a href={`https://map.kakao.com/link/search/${mapQuery}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center rounded-xl border border-line">
              카카오맵
            </a>
            <a href={`https://map.naver.com/p/search/${mapQuery}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center rounded-xl border border-line">
              네이버 지도
            </a>
          </div>
        ) : null}
      </Section>

      {/* 14. 취소·환불 */}
      <Section title="취소·환불">
        {cafe.refund_info ? <p className="whitespace-pre-line text-[15px] leading-7">{cafe.refund_info}</p> : null}
        {cafe.refund_url ? (
          <a href={cafe.refund_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[15px] font-semibold text-brand underline">
            업체 환불 규정 보기
          </a>
        ) : null}
        <p className="mt-2 text-sm text-muted">{KIDS_CAFE_NOTICES.role}</p>
      </Section>

      {/* 15. 사업자 정보 */}
      <Section title="사업자 정보">
        <Rows
          rows={[
            ["상호", fullName],
            ["대표자", cafe.owner_name],
            ["사업자등록번호", cafe.business_number],
            ["주소", cafe.address],
            ["전화", cafe.phone],
          ]}
        />
      </Section>

      {/* 16. 안내 문구 */}
      <section className="space-y-1.5 border-t-8 border-background px-5 pb-28 pt-5 text-sm leading-6 text-muted">
        <p>{KIDS_CAFE_NOTICES.role}</p>
        <p>{KIDS_CAFE_NOTICES.visit}</p>
        <p>정보 확인 날짜: {cafe.verified_at ?? "확인 전"}</p>
        <a
          className="inline-block font-semibold underline"
          href={`mailto:${KIDS_CAFE_CONTACT_EMAIL}?subject=${encodeURIComponent(`[잘못된 정보 신고] ${fullName}`)}`}>
          잘못된 정보 신고
        </a>
      </section>

      {/* 화면 아래 고정 버튼: 예약 링크가 없으면 전화만 */}
      <div className="sticky bottom-0 flex gap-2 border-t border-line bg-white p-3">
        {cafe.booking_url ? (
          <a
            href={cafe.booking_url}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 flex-[1.4] items-center justify-center rounded-xl bg-brand text-[16px] font-bold text-white">
            업체에서 예약하기
          </a>
        ) : null}
        {cafe.phone ? (
          <a
            href={`tel:${cafe.phone}`}
            className={`flex min-h-12 flex-1 items-center justify-center rounded-xl text-[16px] font-bold ${
              cafe.booking_url ? "border border-line" : "bg-brand text-white"
            }`}>
            전화하기
          </a>
        ) : null}
      </div>
    </div>
  );
}

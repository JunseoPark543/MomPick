"use client";

import {
  formatAgeRange,
  formatDayHours,
  formatWon,
  isBenefitActive,
  KIDS_CAFE_PARKING_LABELS,
  label,
  missingKidsCafeItems,
  parseBenefit,
  parseHours,
  parsePrices,
  seoulToday,
  WEEK_DAYS,
} from "@mompick/shared";
import type { ReactNode } from "react";

import { Card } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

import type { Review } from "./KidsCafeReview";

type Item = [string, ReactNode];

function Section({ title, items }: { title: string; items: Item[] }) {
  return (
    <section className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-bold text-muted">{title}</h3>
      <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-sm">
        {items.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted">{name}</dt>
            <dd className="min-w-0 whitespace-pre-line break-words">{value || <span className="text-muted">-</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ExternalLink({ href }: { href: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="break-all underline">
      {href}
    </a>
  );
}

// 업체가 쓴 신청서 전체 (운영팀이 서류와 대조하며 읽는다)
export default function ApplicationCard({ review }: { review: Review }) {
  const { cafe, priv, photoUrls } = review;
  const hours = parseHours(cafe.opening_hours);
  const prices = parsePrices(cafe.prices);
  const benefit = parseBenefit(cafe.benefit);
  const missing = missingKidsCafeItems(cafe, priv);
  const facilities = [
    cafe.has_infant_zone && "영아 공간",
    cafe.has_nursing_room && "수유실",
    cafe.has_diaper_table && "기저귀 교환대",
    cafe.has_stroller_storage && "유모차 보관",
  ].filter(Boolean);

  return (
    <Card>
      <h2 className="text-lg font-bold">신청 내용</h2>
      {missing.length ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">비어 있는 필수 항목: {missing.join(", ")}</p>
      ) : null}

      <div className="mt-4">
        <h3 className="text-sm font-bold text-muted">사진 {cafe.photos.length}장 (첫 장이 대표)</h3>
        {cafe.photos.length ? (
          <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {cafe.photos.map((path, i) => (
              <li key={path} className="relative aspect-square overflow-hidden rounded-lg bg-background">
                {photoUrls[path] ? (
                  <a href={photoUrls[path]} target="_blank" rel="noopener noreferrer">
                    {/* 비공개 저장소의 잠깐 쓰는 주소라 next/image 최적화를 거치지 않는다 */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrls[path]} alt={`사진 ${i + 1}`} className="h-full w-full object-cover" />
                  </a>
                ) : null}
                {i === 0 ? <span className="absolute left-1 top-1 rounded bg-brand px-1.5 text-xs font-bold text-white">대표</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">사진이 없어요.</p>
        )}
      </div>

      <div className="mt-5 grid gap-4">
        <Section
          title="기본 정보"
          items={[
            ["상호 · 지점", `${cafe.name} ${cafe.branch_name}`.trim()],
            ["한 줄 소개", cafe.summary],
            ["소개", cafe.description],
            ["동네", cafe.neighborhood ? `${cafe.neighborhood.sigungu} ${cafe.neighborhood.dong}` : ""],
            ["주소", cafe.address],
            ["업체 전화", cafe.phone],
            ["예약 링크", <ExternalLink key="booking" href={cafe.booking_url} />],
          ]}
        />
        <Section
          title="요금 · 영업시간"
          items={[
            ["아이 기본 요금", formatWon(prices.child)],
            ["보호자 요금", formatWon(prices.guardian)],
            ["기본 이용 시간", cafe.base_minutes ? `${cafe.base_minutes}분` : ""],
            ["추가 요금", prices.extra],
            ["요금 기타", prices.note],
            ["영업시간", WEEK_DAYS.map(({ key, label: day }) => `${day} ${formatDayHours(hours.days[key])}`).join("\n")],
            ["마지막 입장", hours.lastEntry],
            ["휴무 안내", hours.closedNote],
          ]}
        />
        <Section
          title="이용 기준 · 시설"
          items={[
            ["이용 월령", formatAgeRange(cafe.min_months, cafe.max_months)],
            ["키 기준", cafe.height_rule],
            ["보호자 동반", cafe.guardian_rule],
            ["준비물", cafe.supplies],
            ["편의 시설", facilities.join(", ")],
            ["주차", [label(KIDS_CAFE_PARKING_LABELS, cafe.parking_type), cafe.parking_note].filter(Boolean).join(" · ")],
            ["놀이시설", cafe.play_facilities.join(", ")],
            ["음식", cafe.food_info],
            ["파티·단체", cafe.party_info],
          ]}
        />
        <Section
          title="환불 · 사업자"
          items={[
            ["취소·환불", cafe.refund_info],
            ["환불 규정 링크", <ExternalLink key="refund" href={cafe.refund_url} />],
            ["대표자", cafe.owner_name],
            ["사업자등록번호", cafe.business_number],
          ]}
        />
        <Section
          title="맘픽 혜택"
          items={
            benefit
              ? [
                  ["내용", benefit.content],
                  [
                    "기간",
                    `${benefit.startsOn || "시작일 없음"} ~ ${benefit.endsOn || "종료일 없음"}${isBenefitActive(benefit, seoulToday()) ? "" : " (지금은 안 보임)"}`,
                  ],
                  ["사용 방법", benefit.howToUse],
                  ["제외 조건", benefit.exclusions],
                ]
              : [["내용", "혜택 없음"]]
          }
        />
        <Section
          title="담당자 (운영팀만 봐요)"
          items={[
            ["이름", priv?.manager_name],
            ["휴대폰", priv?.manager_phone],
            ["이메일", priv?.manager_email],
            ["사고 연락처", priv?.emergency_phone],
            ["동의", priv?.consent_at ? `개인정보·사진 사용·사실 확인 동의 ${formatDateTime(priv.consent_at)}` : "제출 전"],
          ]}
        />
      </div>
    </Card>
  );
}

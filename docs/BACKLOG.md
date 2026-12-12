# 남은 일 (BACKLOG)

> 앞으로 할 일을 **이 문서 하나**에 모은다. 끝나면 [x] 로 바꾸고 날짜를 적은 뒤 맨 아래 "끝난 것"으로 옮긴다.
> 누가 할 일인지: 👤 사용자 · 🤖 AI 도구 · 🤝 함께 / 🚩 = 정식 출시 전에 꼭 해야 함
> 진행 중인 작업과 인수인계는 `docs/STATUS.md`, 결정과 이유는 `docs/DECISIONS.md`.

## 1. 지금 바로 (사용자)
- [ ] 👤 **대표 페이지 사진 5장** 찍어서 전달 — 목록·기준은 `apps/web/public/photos/README.md` (아이 얼굴 없이, 가로 사진)

## 2. 한 바퀴 테스트 (관리자 계정 등록 완료)
- [x] 🤝 "검증용 테스트 업체" 활동으로 변경 → 시험 뒤 반려로 원복 (2026-11-16)
- [x] 🤝 판매자 웹에서 상품 등록(사진 포함) → 구매자 웹 마켓에 표시 (2026-11-16)
- [x] 🤝 구매자 웹 주문 → 판매자 웹 상품 준비·송장 입력·발송·배송 완료 → 관리자 권한으로 주문·업체 작업 기록 조회 (2026-11-16)
- [x] 🤝 관리자 권한으로 신고 처리·게시글 팩트 체크·베스트·살균 상태 변경 → 앱 반영·작업 기록 확인 (2026-11-17, 관리자 화면과 같은 DB 권한 경로로 검증)
- [ ] 🤝 초기 권한 검사 흔적 정리: seed01 검증용 주문, 데모 업체 연락처(`demo@mompick-demo.dev`)

## 3. 배포
- [x] 중고 보관함·사진 등록·MOMPIK Switch 운영 공개 (2026-12-07). DB와 사진 분석 서버, 구매자 웹 및 관리자 스위치를 적용했다. 공개 후 테스트 회원의 보관함 생성·조회·삭제, 다른 회원 접근 차단과 AI 요청 인증을 확인했다. 설정과 순서는 `docs/DEPLOY.md`에 있다.
- [ ] 제조사 자료를 확인한 모델부터 권장 월령과 출처를 등록한다. 회원 거래가 쌓이면 모델별 시세 표본과 AI 사용 비용을 점검한다.
- [ ] 인스타그램 예약 발송을 운영에 공개할 때 오래된 DB 변경(20261205165429)이 중고 변경보다 앞선 순서로 남아 있는 점을 확인한다. 적용 절차는 `docs/DEPLOY.md`에 있다.
- [x] 👤 도메인 `mompik.com` 구매 (2026-11-16, 가비아)
- [x] 👤 Vercel 가입 + 🤖 프로젝트 4개 만들기·GitHub 자동 배포 연결·첫 배포 (2026-11-16)
- [x] 🤖 도메인 5개 Vercel 프로젝트에 등록 (2026-11-16)
- [ ] 🤖 대표 페이지의 구매자 웹 화면 사진을 `app.mompik.com` 기준으로 다시 찍기 (대표 페이지 링크는 이미 `app.`/`seller.` 로 설정됨)
- [ ] 🤝 EAS Hosting 미리보기(구매자 웹 옛 주소) 정리 여부 결정 — 구매자 웹은 이제 Vercel
- [ ] 🚩👤 Vercel Hobby(무료)는 비상업용 — 수익이 생기기 전에 Pro 로

## 4. 개발 — 다음 후보
- [ ] 🤖 **울베베 로컬 시험 환경 보호**: 이 PC의 Docker Desktop 4.102 + Supabase CLI 3.1.0은 로컬 전용 네트워크를 지정해도 API·DB 포트를 모든 주소에 열었다. `docs/ULBEBE_AGENT_PLAN.md`의 검증 결과처럼 서버를 중지한 상태이며, 이 PC에서만 접근하도록 해결한 후 AI 키를 넣고 다시 사용한다. [관련 Supabase 이슈](https://github.com/supabase/cli/issues/1397)
- [ ] 🤖 **인스타그램 예약 요청 분리**: 기존 `20261205165429` 마이그레이션에는 운영 함수 주소가 들어 있다. 격리 DB에서는 해당 예약 한 가지만 생략해 검증했으며, 로컬이나 별도 시험 환경이 운영 서버를 호출하지 않도록 운영 반영 전에 설정을 분리한다.
- [ ] 🤝 관리자 웹에 `@mompik_2026` 비즈니스 계정 연결. Meta 개발자 앱과 비즈니스 포트폴리오 설정을 확인하고, 향후 콜라보 수락을 지원하는 Meta 통합 로그인으로 테스트 연결을 검증한다. [Meta 통합 로그인 요건](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/eligibility-and-troubleshooting)
- [ ] 🤝 **실제 인스타그램 DM 자동 답장.** 맘픽 운영자가 첫 공동게시물 제안을 직접 보낸 뒤 보호자의 회신이 오면, AI가 첫 DM과 기존 대화를 참고해 답장한다. 로컬 확인 후 운영용 AI를 연결한다. 일반 DM은 대부분 상대가 메시지를 보낸 뒤 24시간 이내에 답장할 수 있다. [Meta DM API](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api)
- [ ] 🤝 공동 작업자 초대 자동 수락. Meta 통합 로그인으로 실제 대기 중인 초대를 조회하고, 모든 계정의 피드·릴스 초대를 수락한다. 수락되면 원본이 맘픽 프로필에도 공동게시물로 표시된다. [Meta 콜라보 API](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/collaboration)
- [ ] 🤝 스토리 태그 처리. 목표는 원본을 맘픽 스토리에 다시 공유하는 것이다. Meta 공개 API에서 태그 알림 수신은 지원하며, 인스타그램의 원본 스토리 다시 공유 동작에 해당하는 API는 확인되지 않았다. [Meta 알림 형식](https://developers.facebook.com/documentation/instagram-platform/webhooks/examples) · [Meta 게시 API](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
- [ ] 🤝 피드·릴스 업로드. 사진 여러 장을 한 피드로 올리는 기능이 필요한지 확인한다. [Meta 게시 API](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
- [ ] 🤝 댓글 자동 답글과 비공개 답장. 어떤 댓글에 반응할지 사용자에게 확인한다. 맘픽 게시물 댓글에 공개 답글을 달거나, 댓글이 달린 뒤 7일 내 비공개 답장을 한 번 보낼 수 있다. [Meta 댓글 API](https://developers.facebook.com/documentation/instagram-platform/comment-moderation) · [Meta 비공개 답장 API](https://developers.facebook.com/documentation/instagram-platform/private-replies)
- [ ] 🤖 판매자: 직원 초대 (대표가 이메일로 담당자 추가 — DB 함수 필요)
- [ ] 🤖 판매자: 쿠폰 참여 (업체 부담·분담 쿠폰 — DB 규칙 필요)
- [ ] 🤖 판매자: 상품 사진 자동 축소 (지금은 원본 그대로 5MB 까지)
- [ ] 🤖 관리자·판매자 웹 공통 부품을 `packages/ui` 로 합치기 (`ui.tsx`·`useLoad`·`supabase.ts` 가 두 곳에 복사돼 있음)
- [ ] 🤖 구매자 웹의 이름표를 `@mompick/shared` `labels.ts` 로 통일
- [ ] 🤖 후기 기능: "구매 확인 후기", 등급·혜택으로 쓴 후기의 "혜택 제공" 표시 (AGENTS.md 원칙)
- [ ] 🤖 주문 취소 + 쿠폰 환불 (살균 신청 취소 시 쿠폰도 돌려주기)
- [ ] 🤝 등급 하락 규칙 정하기 (지금은 한 번 오르면 유지 — 예: 구독 해지 후에도 숲 맘)
- [ ] 🤖 동네 확장: 서울 외 지역 행정동 추가
- [ ] 🤖 (선택) 예시 글 작성 시간 흩어 놓기 — 지금은 모두 "방금 전"처럼 보임

## 5. 정식 출시 전 필수 🚩
- [ ] 🚩👤 **이메일 인증 다시 켜기**: Supabase → Authentication → Email → Confirm email (앱은 "확인 메일을 보냈어요" 안내를 이미 처리함)
- [ ] 🚩👤 **유출 비밀번호 차단 켜기**: Supabase → Authentication 비밀번호 보안(leaked password protection)
- [ ] 🚩🤝 **약관·개인정보처리방침 법률 검토** (`apps/mobile/src/constants/legal.ts` 는 초안) + **판매자 이용약관·입점 계약** 별도 작성
- [ ] 🚩🤖 **거래 기록 보관**: 지금은 탈퇴하면 주문·신청 기록까지 지워짐. 전자상거래법상 보관 기간이 있어 분리 보관 구조 필요
- [ ] 🚩🤝 **실제 결제(PG) 연동**: 주문·구독·살균·안전결제 모두 가짜. 결제 확인·웹훅은 Edge Functions 로 (secret 키는 서버에만)
- [ ] 🚩🤖 **사진 위치 정보 삭제 확인**: 매물 사진 재인코딩 후 EXIF/GPS 가 실제로 빠지는지
- [ ] 🚩🤖 **예시 데이터 삭제**: 가짜 회원 `seed01~15@mompick-demo.dev` 와 그 글·매물·채팅 (Auth 사용자 삭제 시 연결 데이터도 함께 지워짐), 데모 업체 2곳 정리
- [ ] 🚩👤 **운영 설정값 최종 확인**: 베스트·신고 기준, 수수료율, 쿠폰 금액
- [ ] 🚩🤖 **RLS 성능 정리**: 한 테이블에 읽기 정책이 여러 개라는 성능 경고(multiple permissive policies) 정책 합치기
- [ ] 🚩🤖 **공개 DB 함수 보안 검토**: 보안 점검에서 로그인 회원이 실행할 수 있는 `SECURITY DEFINER` RPC 18개 경고(2026-11-17). 주문·입점 신청·권한 확인 등 필요한 함수의 실행 권한과 내부 사용자 검사를 재검토. 작업 기록 트리거 함수는 외부 실행 불가 확인. 새 `can_report_chat_room` 함수는 신고 권한 정책의 순환 참조를 피하기 위한 내부 참여 여부 확인 함수다.
- [ ] 🚩🤝 **DB 리전**: 지금 시드니(ap-southeast-2). 한국 사용자 속도를 위해 서울(ap-northeast-2) 이전 검토

## 끝난 것
- [x] 관리자 웹 `/instagram`에서 맘픽이 먼저 보낸 예시 DM과 보호자의 공동게시물 문의를 로컬 AI가 이어서 답장하는 흐름 제공 (2026-12-02)
- [x] 신고 등록 권한의 무한 반복 오류 수정: 다른 회원 글 신고 성공·본인 글 신고 차단, 채팅 신고 권한은 별도 내부 확인 함수로 유지 (2026-11-17)
- [x] 관리자 운영 한 바퀴 시험: 팩트 체크·베스트·글 숨김·신고 확인·살균 예정/완료 → 구매자 웹 반영·작업 기록 5건 확인, 시험 데이터 원복 (2026-11-17)
- [x] 구매자 웹 상품 상세 주소 직접 접속·새로고침 시 홈으로 이동하던 문제 수정·실제 도메인 확인 (2026-11-17)
- [x] `SUPABASE_PW` 로컬 환경 변수 삭제 확인 — 사용자 완료 확인 (2026-11-16)
- [x] 판매자·구매자·관리자 한 바퀴 시험: 사진 상품 등록·주문·배송 완료·관리자 조회, 시험 상품·주문·사진·등급 쿠폰 삭제 및 업체 반려 원복 (2026-11-16)
- [x] 판매자 본인 상품 사진 조회 권한 추가 — Storage API 사진 삭제·목록 확인 가능 (2026-11-16)
- [x] 관리자 웹 로그인·검증용 업체 반려 동작 — 사용자 확인 (2026-11-16)
- [x] 관리자 작업 기록 누락 수정·운영 DB 적용·권한 회귀 검사(시험 변경 원복) (2026-11-16)
- [x] 가비아 DNS 입력·5개 도메인 Vercel 검증·HTTPS 접속 확인, `www` → 대표 주소 308 이동 (2026-11-16)
- [x] 관리자 전용 계정 가입·등록 — 사용자 완료 확인, DB 에 관리자 1명 등록 확인 (2026-11-16)
- [x] 베스트·신고 기준값 원복 확인 — `best_post_min_likes = 10`, `report_hide_threshold = 3` (2026-11-16)
- [x] 동네 데이터 출처 표기 — 앱 설정 > 오픈소스·데이터 출처 (2026-11-13)
- [x] 회원 탈퇴, 신고·차단 기능 (2026-11-13)
- [x] 관리자 웹·판매자 웹 1차 개발 (2026-11-16)
- [x] 대표 페이지(`apps/web`): 메인 + 입점 안내 (2026-11-16)

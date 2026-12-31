# 배포·DB 작업 방법

## 개발 서버와 운영 서버 (2026-12-31)

|  | 개발 서버 | 운영 서버 |
|---|---|---|
| Git 브랜치 | `dev` (AI가 작업 후 바로 푸시) | `main` (사용자가 요청할 때만) |
| 대표 페이지 | `https://dev.mompik.com` | `https://mompik.com` |
| 구매자 웹 | `https://dev-app.mompik.com` | `https://app.mompik.com` |
| 판매자 웹 | `https://dev-seller.mompik.com` | `https://seller.mompik.com` |
| 관리자 웹 | `https://dev-admin.mompik.com` | `https://admin.mompik.com` |
| Supabase | MomPick-dev `yryhjpbudqzgtixeuiff` (서울) | MomPick `otbegcnauueufxlrsxqo` (시드니) |
| Vercel 환경 변수 | Preview (모든 브랜치 미리보기) | Production |
| PC 개발 서버 | `.env.local` = 개발 DB | 사용 안 함 |

**개발 주소 보호**: Vercel Standard Protection 으로 사장님 Vercel 계정에 로그인해야 열린다. 폰에서도 Vercel 에 한 번 로그인해 두면 된다. 검색엔진에도 노출되지 않는다.

**작업 순서**
1. AI는 `dev` 에서 작업하고, 기능 하나를 끝내면 로컬 검증 → 커밋 → `git push origin dev`. DB 변경이 있으면 푸시 전에 `npm run db:push:dev`.
2. Vercel 이 4개 개발 주소를 다시 만든다(1~3분). 사용자가 개발 주소에서 확인한다.
3. 사용자가 "운영 배포해 줘"라고 하면:
   1. `npm run db:status:prod` 로 운영에 없는 SQL 을 확인한다. 있으면 사용자에게 알리고 `npm run db:push:prod`, 그다음 `npx supabase db advisors --remote=otbegcnauueufxlrsxqo --type security`. 새 서버 함수가 있으면 `npx supabase functions deploy <이름> --remote=otbegcnauueufxlrsxqo`.
   2. `git switch main && git merge --ff-only dev && git push origin main && git switch dev`. 빨리 감기(ff-only)가 안 되면 멈추고 사용자에게 알린다.
      - **첫 운영 배포 (2027-01-01 준비 완료)**: 12-27 운영 커밋 `7336054` 를 `dev` 에 합쳤다(merge). 이제 `origin/main` 이 `dev` 안에 있어 빨리 감기가 된다. 로컬 `main` 은 `git switch main && git reset --hard origin/main` 으로 맞춘 뒤 빨리 감기한다(로컬 `main` 에만 있던 커밋은 모두 `dev` 에 들어 있다).
   3. 운영 주소 4곳을 열어 확인한다.
- 날짜별 적용 순서(아래 12-29, 12-22 절)는 "운영 반영" 단계에서 그대로 따른다.

**첫 운영 배포 순서 (2027-01-01, 운영 미적용 6개)** — 개발 DB 를 운영과 같은 단계(`20261222050200`)로 되돌린 뒤 이 순서로 올려 오류 없이 적용되는 것과 결과 구조가 이전 개발 DB 와 같음을 확인했다.
1. 사용자에게 알리고 휴대폰 인증 앱(Google Authenticator 등)을 준비시킨다. 관리자 2단계 로그인(050300)이 적용되면 관리자는 로그인 직후 인증 앱을 등록해야 한다.
2. 서버 함수 먼저: `npx supabase functions deploy upload-used-photo analyze-used-photo ulbebe-agent --remote=otbegcnauueufxlrsxqo --use-api` (운영에는 `upload-used-photo` 가 없고, 나머지 둘은 12-07·12-12 버전이다). 비밀 값(Gemini 등)은 운영에 이미 있다.
3. `npm run db:push:prod -- --yes` → `050300` 관리자 2단계, `050400` 제휴 QR, `050500` 사진 직접 쓰기 차단, `050600` 등급·특권 차단, `20261229100000` 키즈카페 입점, `20261231090000` 12-27 배포에서 빠진 제품 확인·리콜 신고·비공개 주문 차단. 이어서 `npx supabase db advisors --remote=otbegcnauueufxlrsxqo --type security`.
4. 곧바로 `main` 에 빨리 감기로 올려 웹 4곳을 배포한다 (Hobby 는 한 번에 하나씩 빌드해 10분쯤). 그 사이 옛 구매자 웹의 중고 사진 올리기와 관리자 웹은 잠시 쓸 수 없다.
5. 운영 주소 4곳, 관리자 로그인과 인증 앱 등록, 마켓·키즈카페, 중고 등록 화면의 카시트 확인 칸을 확인한다. 실제 회원 데이터에 시험 글을 남기지 않는다.
- **20261222050100·050200 은 운영 적용 버전(12-27)이다.** 이전 개발본에만 있던 내용은 `20261231090000` 으로 옮겼고, `050600` 의 제한 목록·해제 부분은 운영 `050200` 에 이미 있어 뺐다. 적용 기록(migration history)은 고치지 않는다.

**개발 DB 에 해 둔 것 (2026-12-31)**
- 2027-01-01 에 `20261222050200` 까지 되돌렸다가(`db reset --version`) 나머지를 다시 적용해 지금은 마이그레이션 44개가 파일 그대로 들어가 있다. 되돌리기 전에 사진 저장소 칸(버킷)을 비우고 지워야 한다(`storage.allow_delete_query`, 개발 DB 에서만). 서버 함수 `upload-used-photo`·`analyze-used-photo`·`ulbebe-agent`, `npm run seed` 예시 회원 15명·글 27개·중고 매물 12개·채팅 3개. 예시 회원 비밀번호는 `scripts/seed-accounts.local.json`(Git 제외).
- 로그인 설정은 `supabase/config.toml` 의 `[remotes.dev]` 칸을 `npx supabase config push --remote=yryhjpbudqzgtixeuiff` 로 적용했다 (가입 메일 확인 끔·비밀번호 8자 이상 등 운영과 같게, 돌아올 주소만 개발 주소). 운영 로그인 설정은 이 파일로 덮어쓰지 않는다.
- **하지 않은 것**: 인스타그램 함수·비밀 값·예약 연결(`instagram_dm_scheduler_secret.project_ref` 는 NULL — 같은 DM 이 두 번 나가지 않게). Gemini 키(사진 분석·울베베 AI 는 개발 서버에서 동작하지 않음). 관리자 계정(개발 DB `admin_users` 에 따로 넣어야 한다).
- DB 비밀번호는 저장소 밖 `%USERPROFILE%\.mompick-secrets\dev-db-password.txt`. 대시보드에서 언제든 재설정할 수 있다.
- 무료 요금제라 7일 동안 요청이 없으면 일시 정지된다. Supabase 대시보드에서 Restore 를 누르면 다시 켜진다.

**가비아 DNS (개발 주소)**: 아래 "도메인" 절의 표에 함께 적는다.

## 2026-12-27 네 항목만 배포할 때

- 운영 기준 커밋은 `0991bf5`다. 이 버전의 `20261222050100_direct_trade_only.sql`과 `20261222050200_trade_reports.sql`만 적용한다. 이미 거래가 완료된 기록은 유지한다. 거래 제한 내역은 외부에서 직접 조회할 수 없고 관리자 권한을 확인하는 함수로만 검토·제한·해제한다. 신고 처리 중에만 신고 시점까지 최근 대화 최대 20개를 조회한다.
- **이전 로컬 개발본과 같은 번호의 SQL 내용이 다르다.** 다음 배포 전에 이 두 파일은 운영에 적용한 버전으로 유지한다. 기존 개발본에서 빠진 제품 확인과 비공개 메뉴 관련 SQL은 필요한 시점에 새 번호로 분리한다. 기존 `20261222050600`의 제한 목록·해제 부분은 이미 두 번째 변경에 포함했다. 다시 실행하지 않는다. 다른 기능은 배포 전에 별도 확인한다.
- 가입 후 기본 이동 주소는 `https://app.mompik.com`이다. 메일 링크는 `https://app.mompik.com/login`과 `https://seller.mompik.com/login`만 지정했다. 최소 비밀번호 길이 8자, 비밀번호 변경 재확인, `sign_in_sign_ups = 15`를 적용했다. 관리자 로그인 규칙은 유지했다.
- 운영 메일 발송 서비스가 없어 가입 확인 메일을 필수로 설정하지 않았다. 로컬 `supabase/config.toml`은 메일 확인을 시험하는 용도다. 설정 전체를 운영으로 복사하지 않는다. 발송 서비스 연결 후 두 사이트에서 각각 확인 메일 수신·링크·로그인을 확인하고, 운영의 이메일 확인 필수 전환과 유출 비밀번호 차단 가능 여부를 검토한다.
- 국내 위치 찾기 범위는 서울 행정동 427개다. 선택한 동 코드만 저장한다. 운영 확인은 공개 화면과 응답 헤더, DB 적용 기록, 권한 조회로 한다. 실제 계정 생성이나 신고·거래가 필요한 시험에는 별도로 승인한 시험 계정을 쓴다.

## 2026-12-29 키즈카페 입점 적용 순서

판매자 웹(`seller.mompik.com`)과 관리자 웹(`admin.mompik.com`의 대시보드·키즈카페 입점)이 새 키즈카페 표·함수·저장소를 쓴다. **DB를 먼저, 웹을 나중에** 올린다. 웹만 먼저 올라가면 가입한 업체의 신청 현황·신청서와 관리자 대시보드가 열리지 않는다. 아래 12-22 변경이 아직 운영에 없으면 그 순서를 먼저 따른다.

1. `npm run db:status:prod`로 운영에 없는 SQL을 확인한다. 사용자에게 알린 뒤 `npm run db:push:prod`로 `20261229100000_kids_cafes.sql`을 적용한다 (업체 종류 칸 추가, 키즈카페 3개 표, 비공개 저장소 2개, 키즈카페 업체의 상품 등록 차단).
2. `npx supabase db advisors --remote=otbegcnauueufxlrsxqo --type security`를 돌리고, `npm run db:types`로 손으로 더한 타입을 실제 타입으로 바꾼다.
3. 그다음 GitHub `main`에 올려 판매자·관리자 웹을 배포한다. 구매자 웹은 표가 없으면 제휴 키즈카페 영역만 숨기므로 순서에 묶이지 않지만, 같은 푸시로 함께 올라간다. 기존 상품 판매 업체도 판매 메뉴 대신 입점 현황으로 이동한다 (`packages/shared/src/launch.ts`의 `isSellerCommerceEnabled`).
4. 운영에서 시험 계정으로 신청서 시작→제출까지 확인하고, 관리자 웹 `키즈카페 입점`에서 보이는지 본 뒤 시험 업체는 보완 요청으로 돌려 두거나 지운다. 공개하지 않는다. 실제 업체 정보·가상 업체를 운영 DB에 넣지 않는다.

**로컬 시험 방법 (2026-12-29)**: 운영 Supabase를 쓰지 않고 Docker로 `public.ecr.aws/supabase/postgres:17.11.0.019`를 `127.0.0.1`에만 열어 띄운 뒤, 같은 Docker 전용 네트워크에서 `gotrue`·`storage-api`·`postgrest` 컨테이너로 로그인·저장소·DB API 표를 만들고 이 PC 전용 포트에만 연결했다. 인스타그램 예약 2건(운영 함수 호출)은 복사본에서 빼고 마이그레이션 43개를 적용했다. 권한 시험은 `docker exec -i <컨테이너> psql -U postgres -d postgres -v ON_ERROR_STOP=1 < scripts/check-kids-cafes.sql`. 판매자 웹은 `NEXT_PUBLIC_SUPABASE_URL`·`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 시험 서버 값으로 덮어쓴 채 `npx next dev --port 3002 -H 127.0.0.1`로 실행했다. 관리자 웹은 같은 방법으로 `--port 3001`에 띄우고, 시험 관리자는 시험 로그인 서버 API로 가입·`admin_users` 등록·TOTP 등록까지 마친 뒤 6자리 코드를 계산해 2단계 로그인했다 (인스타그램 화면은 열지 않았다). 구매자 웹은 같은 두 값을 `EXPO_PUBLIC_SUPABASE_URL`·`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`로 덮어써 `npx expo export -p web --output-dir <임시 폴더>`로 내보낸 뒤, 결과물에 운영 주소가 없는지 확인하고 `127.0.0.1`에만 연 정적 서버로 열었다. 예시 업체 3곳은 `scripts/local-kids-cafe-examples.mjs` (사용법은 파일 맨 위). 시험 서버의 비밀번호·키는 임시 폴더에만 두고 Git에 넣지 않는다. 저장소 최상위에서 `supabase start`를 쓰지 않는 이유는 `docs/ULBEBE_AGENT_PLAN.md`에 있다.

## 2026-12-22 거래 보호·가입·지역 제휴 적용 순서

이 변경은 로컬에 있다. GitHub main 푸시가 웹 네 곳의 실제 배포를 시작한다. 웹만 먼저 올리면 새 매물 칸과 함수가 없어 목록이나 신고가 열리지 않는다. DB만 먼저 올리면 이전 버전에서 사진 등록과 관리자 접근이 중단될 수 있다. 사용자가 배포를 요청할 때 아래 순서로 준비한다.

1. 운영과 분리한 Supabase에서 먼저 시험한다. 운영의 현재 버전과 DB 백업·복구 방법을 확인한다. 인증 설정 전체를 로컬 파일로 덮어쓰지 않는다. 이메일 발송 환경과 확인 링크 허용 주소에 구매자 `https://app.mompik.com/login`과 판매자 `https://seller.mompik.com/login`을 검토한다. 가입 메일 확인, 비밀번호 정책·유출 비밀번호 차단, 로그인 시도 제한은 호스팅 설정에서 별도로 확인한다.
2. **관리자 잠금 방지**를 위해 TOTP 등록 및 확인을 먼저 켠다. 관리자 웹 미리보기로 기존 관리자 계정의 첫 등록과 재로그인을 확인한다. 계정 소유 확인과 복구 권한을 가진 담당자를 정한다. 기기를 잃으면 소유 확인 후 권한 있는 담당자가 기존 세션과 분실 기기의 등록을 해제하고 새 기기를 등록하도록 한다. 처리 담당자와 시각을 남긴다. QR·비밀값·6자리 번호는 보관하거나 공유하지 않는다. [Supabase TOTP 안내](https://supabase.com/docs/guides/auth/auth-mfa/totp)를 참고한다.
3. 사진 함수 `upload-used-photo`, `analyze-used-photo`, `ulbebe-agent`를 로그인 확인이 켜진 상태로 각각 배포한다. 기존 AI 공개 설정은 유지한다. 새 함수는 서버 환경의 키로 검사를 통과한 JPEG만 회원 폴더에 저장한다. 간단한 사물 사진으로 저장·조회·본인 삭제와 임의의 직접 업로드 차단을 확인한다. 최종 차단은 050500 적용 후 동작한다.
4. DB와 웹 버전을 함께 전환할 시간을 정한다. `npm run db:status:prod`로 누락 이력을 대조한다. 이번 SQL은 20261222의 050100 무료 직거래, 050200 신고 검토, 050300 관리자 2단계, 050400 제휴, 050500 사진 직접 쓰기 차단, 050600 별도 해제·비공개 권한 순이다. 사진 등록 공백을 피하려면 앞 네 파일까지 담은 별도 배포 작업본에서 우선 적용하고 구매자 웹 교체 직후 마지막 두 파일을 적용하거나, 점검 시간에 전부 전환한다. 적용 이력 자체를 고치지 않는다.
5. `npm run db:types`로 실제 타입을 다시 만들고 로컬에서 추가한 함수·칼럼과 대조한다. `npx supabase db advisors --remote=otbegcnauueufxlrsxqo --type security`와 [검사표](LAUNCH_CHECK.md)를 재실행한다. 4개 웹의 관리자 로그인, 매물·채팅·신고와 사진, 제휴 QR을 확인한다. 이전 버전으로의 복구도 DB·함수와 웹을 함께 검토한다. 관리자 2단계 확인을 우회하거나 기존 회원 기록을 지우지 않는다.

## 계정·프로젝트
- **과거 Expo(EAS) 프로젝트** `@koreawnstj12abc/mompick` (projectId `ee67da75-47f0-4a1d-b85e-c50bc9309e90`) — https://expo.dev/accounts/koreawnstj12abc/projects/mompick
- **Supabase 운영 프로젝트**: MomPick, ref `otbegcnauueufxlrsxqo`, 리전 ap-southeast-2(시드니).
- **Supabase 개발 프로젝트** (2026-12-31): MomPick-dev, ref `yryhjpbudqzgtixeuiff`, 리전 ap-northeast-2(서울). CLI 의 기본 연결(`supabase/.temp/project-ref`)은 **개발** 프로젝트다.
- **GitHub**: https://github.com/JunseoPark543/MomPick (main 브랜치)

## 도메인 (mompik.com, 2026-11-16 가비아에서 구매, 네임서버는 가비아 기본)
| 주소 | 연결할 곳 | Vercel 프로젝트 Root Directory |
|---|---|---|
| `mompik.com`, `www.mompik.com` | 대표 페이지 | `apps/web` |
| `app.mompik.com` | 구매자 웹 | `apps/mobile` (`apps/mobile/vercel.json` 사용) |
| `seller.mompik.com` | 판매자 웹 | `apps/seller` |
| `admin.mompik.com` | 관리자 웹 | `apps/admin` |
- **Vercel 프로젝트** (계정 junseopark543): `mompik-web`, `mompik-app`, `mompik-seller`, `mompik-admin` — GitHub `main` 에 올리면 자동 배포. 임시 주소 `https://<프로젝트>.vercel.app`
- 사용자가 로컬 브라우저에서 변경을 확인한 뒤 직접 배포한다. 작업 방식은 `AGENTS.md`를 따른다.
- **가비아 DNS 기록** (2026-11-16 Vercel 이 알려 준 값):

  | 타입 | 호스트 | 값 |
  |---|---|---|
  | A | @ | 216.198.79.1 |
  | A | @ | 64.29.17.1 |
  | CNAME | www | 0fc43d185c2a5213.vercel-dns-017.com. |
  | CNAME | app | a9d74b01c312fd51.vercel-dns-017.com. |
  | CNAME | seller | 74c646872bc68188.vercel-dns-017.com. |
  | CNAME | admin | e78c34fb4465b9e8.vercel-dns-017.com. |
  | CNAME | dev | cname.vercel-dns.com. (개발 대표 페이지, 2026-12-31) |
  | CNAME | dev-app | cname.vercel-dns.com. (개발 구매자 웹) |
  | CNAME | dev-seller | cname.vercel-dns.com. (개발 판매자 웹) |
  | CNAME | dev-admin | cname.vercel-dns.com. (개발 관리자 웹) |
  - 개발 주소 4개는 Vercel 각 프로젝트에 `dev` 브랜치 전용 도메인으로 등록돼 있다(2026-12-31, 소유 확인 완료). 가비아에 위 CNAME 4줄을 넣으면 연결된다.
  - 확인: `npx vercel@latest domains verify <주소>`
- **연결 확인 완료 (2026-11-16, Codex)**: 5개 도메인 모두 DNS 기록 일치, Vercel `domains verify` 결과 `ok`·`configured-correctly`, HTTPS 접속 200. `www.mompik.com` 은 `https://mompik.com/` 으로 308 이동.
- 웹 4개 모두 **Vercel** (EAS Hosting 은 내 도메인 연결이 유료 요금제라서). 가비아 → DNS 관리에서 Vercel 이 알려 주는 기록(A·CNAME)을 넣는다.
- Vercel 환경 변수: Next.js 3개는 `NEXT_PUBLIC_SUPABASE_URL`·`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`(관리자·판매자), 대표 페이지는 `NEXT_PUBLIC_APP_WEB_URL=https://app.mompik.com`, `NEXT_PUBLIC_SELLER_SIGNUP_URL=https://seller.mompik.com/signup`. 구매자 웹은 `EXPO_PUBLIC_SUPABASE_URL`·`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- 구매자 웹의 번호가 들어가는 주소(`/post/123` 등)는 `apps/mobile/vercel.json` 의 rewrites 로 `post/[id].html` 에 연결. 배포 후 실제로 열어 확인할 것.
- Vercel 무료(Hobby) 요금제는 **비상업용**이 조건이다. 정식 서비스(수익 발생) 전에는 Pro 로 바꾼다.

## 비밀 값 위치
- `apps/mobile/.env.local`에 구매자 웹의 공개 값 `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 둔다. 형식은 `apps/mobile/.env.example`을 참고한다. **2026-12-31부터 PC의 `.env.local`(구매자·판매자·관리자)은 개발 DB 값**이다. 운영 값은 Vercel Production 환경 변수에만 있다. 바꾸기 전 파일은 저장소 밖 `%USERPROFILE%\.mompick-secrets\env-backup-2026-12-31\`에 있다.
- DB 비밀번호·secret 키는 앱 환경 변수에 넣지 않는다. CLI 로컬 인증 정보·저장소 밖에서만 관리한다.
- `apps/mobile/.env.local` 의 과거 `SUPABASE_PW` 줄 삭제 여부는 아직 사용자 확인 필요(`docs/BACKLOG.md`). 이 파일의 비밀 값은 출력하거나 커밋하지 않는다.

## DB 변경 (맨 위 폴더에서)
1. `supabase/migrations/<YYYYMMDDHHMMSS>_설명.sql` 새 파일 작성 (RLS·권한 포함)
2. `npm run db:push:dev` — 개발 DB 에 적용하고 `npx supabase db advisors --remote --type security` 로 점검
3. `npm run db:types` — 개발 DB 기준으로 `packages/shared/src/database.types.ts` 다시 만들기
4. `npm run db:status:dev` / `db:status:prod` — 적용 기록 확인
5. 운영 배포 때 `npm run db:push:prod` — 운영 DB 에 적용 (**먼저 사용자에게 알림**). 순서는 위 "개발 서버와 운영 서버"
- 01~11 번은 대시보드에서 수동 적용 후 `supabase migration repair --status applied` 로 기록함 (2026-11-16).

## 구매자 웹 (`apps/mobile`)

- 로컬에서 `npx expo export --platform web`으로 빌드하고 `npx expo serve`로 확인한다.
- 구매자 웹은 중고 탭을 기본 공개한다. 보관함과 AI 추천에는 ‘화면 예시’를 표시한다. 중고 탭을 다시 ‘준비 중’으로 돌릴 때는 `EXPO_PUBLIC_USED_DESIGN_PREVIEW=0`으로 빌드해 배포한다.
- Vercel 배포 주소는 [app.mompik.com](https://app.mompik.com)이다. [옛 EAS Hosting 미리보기](https://mompick--mwb6k3uwi0.expo.app)는 2026-11-16에 생성했다.

### 중고 사진으로 판매글 초안 작성

- 구매자 웹은 기본적으로 사진 미리보기를 제공한다. 분석을 사용하려면 해당 환경의 DB에 `20261207085612_used_photo_analysis_quota.sql`을 적용하고 Supabase Edge Function `analyze-used-photo`를 배포한 뒤, 구매자 웹을 `EXPO_PUBLIC_USED_PHOTO_AI_ENABLED=1`로 빌드한다.
- 함수의 서버 설정은 `USED_PHOTO_AI_ENABLED=true`, `GEMINI_API_KEY`, 선택 사항인 `USED_PHOTO_AI_MODEL`(기본 `gemini-3.5-flash-lite`)이다. 로컬에서는 Supabase CLI로 같은 함수를 실행하고 구매자 웹을 로컬 Supabase에 연결한다. Gemini 키는 서버에만 둔다.
- 로그인한 회원이 분석을 눌렀을 때만 축소한 JPEG를 보낸다. 한국 시간 기준 회원당 일일 호출 한도는 `app_settings.used_photo_analysis_daily_limit`(기본 5회)에서 읽는다. 각 회원은 본인 요청만 차감할 수 있고 사용 횟수 표에는 직접 접근할 수 없다. 공급자 호출이 실패해도 이미 차감한 요청은 횟수에 포함된다.
- 관리자는 `admin.mompik.com/settings`의 **중고 사진 AI 분석**에서 기능을 켜거나 끌 수 있다. 변경 사항은 DB에 바로 반영되고 작업 기록에 남는다. 끄면 새로운 분석 요청과 한도 차감이 중단되며, 이미 시작된 분석은 끝날 수 있다. 구매자는 사진 정보를 직접 입력할 수 있다. 함수의 플랫폼 JWT 검증과 함수 내부 Auth 검증을 함께 사용한다.
- 판매자는 제안된 이름·카테고리를 수정한 뒤 기존 판매 양식에서 상태와 가격을 정하고 제출한다. 두 화면은 브라우저 메모리를 통해 사진과 초안을 주고받는다. 새로고침하면 일반 판매 등록 양식이 열린다.

### 중고 보관함과 교체 계획

1. 배포 승인 후 먼저 해당 환경의 DB 변경 목록을 확인한다. 중고 기능은 사진 한도(085612), 보관함(091203), 양측 확인 금액·활동 집계(091806), 교체 계획(091807), 관리자 스위치(105014) 순서다. DB 적용 후 보안 점검을 실행하고, 최신 `analyze-used-photo` 함수를 배포한다.
2. 구매자 웹을 `EXPO_PUBLIC_USED_INVENTORY_ENABLED=1`로 빌드하면 내 육아용품·추천·거래가 로그인한 회원의 실제 기록에 연결된다. AI 분석을 함께 열려면 위의 서버 설정과 `EXPO_PUBLIC_USED_PHOTO_AI_ENABLED=1`을 적용한다. 보관함만 켜도 사진과 상품 정보를 직접 입력할 수 있다.
3. 테스트 계정 두 개로 비공개 저장 → 판매 등록 → 거래 완료 → 판매 금액 제안 → 구매자 확인 → 구매자 보관함 담기 순서로 확인한다. 보관함 판매 초안을 새로고침하면 보관함에서 다시 시작한다. 공개를 중단할 때는 해당 웹 플래그를 0으로 다시 빌드하고, AI 호출도 중단하려면 서버 플래그를 끈다. 회원이 저장한 기록은 유지한다.

시세는 공개 브랜드·모델·분류가 같은 최근 90일 자료를 사용한다. 판매 희망가와 양측 확인 실거래가를 각각 5건부터 표시하며, 회수액에는 실거래가만 쓴다. 월령 추천 자료는 운영자가 제조사 출처를 확인해 `private.used_manufacturer_age`에 등록한다. 카시트는 자동 추천과 시세에서 제외한다. 사용 여부 알림은 회원이 켰을 때 추천 화면에 표시한다.

운영자는 DB의 `private.used_feature_daily`에서 날짜별 보관함·판매·거래·추천·교체 계획 건수를 확인할 수 있다. 등록 소요시간은 `*_registration_timed`의 `elapsed_seconds / total`로 확인한다. `private.used_analysis_daily`에는 모델별 완료·실패·소요시간과 공급자가 돌려준 토큰 수를 집계한다. 호출 비용을 추정하려면 서버에 해당 모델의 입력·출력 100만 토큰당 USD 단가를 각각 `USED_AI_INPUT_USD_PER_MILLION`, `USED_AI_OUTPUT_USD_PER_MILLION`으로 넣는다. 비용 평균의 분모는 단가와 사용량을 모두 확인한 `priced_calls`이며, 0건이면 추정값을 제공할 수 없다.

격리된 로컬 Supabase에 마이그레이션과 기본 동네 데이터가 있는 상태에서 프로젝트 루트의 `scripts/check-owned-inventory.sql`, `scripts/check-used-trade-prices.sql`, `scripts/check-used-switch-insights.sql`을 실행하면 된다. 테스트는 임시 회원·매물로 실행한 뒤 트랜잭션을 되돌린다.

2026-12-07 중고 기능을 적용하면서 더 오래된 인스타그램 예약 발송 변경(20261205165429)은 대기 상태로 유지했다. 나중에 예약 발송을 공개할 때 이 순서 차이를 확인하고, 예약 발송 변경까지 적용하기로 한 뒤 CLI의 `--include-all` 옵션으로 누락된 변경을 포함한다.

2026-12-12 울베베 배포 때도 이 인스타그램 예약 변경은 대기 상태로 유지했다. 울베베 DB 변경 3건(`20261211055958`, `20261212110246`, `20261212123851`)만 별도 작업 폴더에서 `--dry-run`으로 확인한 뒤 운영에 반영했고, 울베베 Edge Function과 구매자·관리자 웹을 배포했다. 울베베는 운영 설정의 `ulbebe_chat_enabled`가 기본 꺼짐이며, 관리자가 켜기 전에는 새 AI 요청이 중단된다. 일반 회원에게 켜기 전 개인정보·사진 처리 검토는 `docs/BACKLOG.md`에 남아 있다. 대기 중인 인스타그램 예약 변경을 무심코 `--include-all`로 적용하지 않는다.

## 과거 안드로이드 테스트 빌드 기록

- 첫 테스트 빌드는 2026-11-13에 생성했다 (versionCode 1, 모노레포 이동 전 코드 기준). 서명 키는 Expo 서버에 있다.

## 관리자 웹 (`apps/admin`)
- 비밀 값: `apps/admin/.env.local` — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (구매자 웹과 같은 공개 값. 형식은 `.env.example`). secret 키는 넣지 않는다.
- 내 컴퓨터에서: 맨 위 폴더에서 `npm run admin` → http://localhost:3001
- **관리자 계정 등록**: 첫 계정은 사용자가 가입 후 Supabase SQL Editor 에서 직접 등록 완료(2026-11-16, DB 관리자 1명 확인). 추가 등록도 사용자 승인 없이 실행하지 않는다. 방법: 가입한 계정 이메일을 아래 SQL 에 넣고 SQL Editor 에서 실행(실제 이메일은 저장소 문서에 적지 않는다).
  ```sql
  insert into public.admin_users (user_id, note)
  select id, '관리자' from auth.users where email = '<이메일>';
  ```
- **Vercel 배포 완료**: 프로젝트 `mompik-admin`, Root Directory `apps/admin`, 주소 https://admin.mompik.com. GitHub `main` 자동 배포.
- 관리자 로그인·검증용 업체 반려는 사용자 확인 완료(2026-11-16). 작업 기록 누락 수정(`20261116131456`) 운영 적용 완료. 이전 누락 기록은 복원하지 않으며 이후 변경부터 기록한다.
- 작업 기록 회귀 검사: `npx supabase db query --remote --file scripts/check-admin-actions.sql --yes` (`--remote` 만 쓰면 개발 DB). 운영 DB에서 돌릴 때는 `--remote=otbegcnauueufxlrsxqo` 로 바꾸고 실행 전 사용자에게 알린다. 등록된 관리자와 검증용 업체 대표가 필요하며, 관리자 변경 기록·변경 전후 값·일반 회원 권한을 검사하고 마지막에 시험 변경과 기록을 모두 원복한다.

### Meta 개발자 초기 설정

1. 맘픽을 운영하는 페이스북 계정으로 로그인한다. 처음 이용할 때는 계정 소유자가 Meta 개발자 등록과 본인 확인을 진행한다. [Meta 개발자 등록](https://developers.facebook.com/documentation/development/register)
2. Meta 개발자 대시보드에서 앱을 만들고 **Manage messaging & content on Instagram** 사용 사례를 선택한다. 앱 이름으로 `맘픽 관리자`를 사용할 수 있다. [Meta 앱 만들기](https://developers.facebook.com/documentation/development/create-an-app)
3. `@mompik_2026`을 관리하는 Meta 비즈니스 포트폴리오를 앱에 연결한다. 앱을 만든 뒤 **Use cases → Manage messaging & content on Instagram → Customize → API setup with Unified login**에서 연결을 설정한다. [통합 로그인 설정](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)
4. 개발 모드에서 `@mompik_2026`을 인스타그램 테스터로 추가하고 인스타그램 웹의 **설정 → 웹사이트 권한 → 앱 및 웹사이트 → 테스터 초대**에서 승인한다. DM과 공동 작업자 초대 테스트에는 `instagram_basic`, `instagram_manage_messages`가 필요하다. [Meta 테스트 계정 안내](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started#step-2--generate-a-test-access-token) · [권한 문서](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/permissions)

### 인스타그램 DM 로컬 테스트

- 개발 서버에서 관리자 계정으로 로그인하고 인스타그램 DM을 연다. 화면 상단에 맘픽이 직접 보낸 공동게시물 제안의 예시가 표시된다. ‘공동게시물 문의로 테스트’를 누른 뒤 ‘어느 계정을 검색하면 돼요?’처럼 후속 질문을 입력해 답장이 앞선 DM을 이어가는지 확인한다. [인스타그램 DM](http://127.0.0.1:3001/instagram)
- 같은 화면 아래에서 보조 인스타그램 계정을 입력하고 ‘시험 시작’을 누르면 실제 DM을 시험한다. 맘픽에서 보조 계정에 먼저 제안 DM을 보내고, 시작 후 보조 계정에서 답장한다. 화면을 열어 둔 동안 새 텍스트 DM을 확인해 로컬 AI로 답장한다. Meta 개발 모드에서는 보조 계정의 테스터 등록이 필요할 수 있다.
- 관리자 웹의 로컬 `.env.local`에서 `META_INSTAGRAM_TEST_ACCESS_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL`을 읽는다. 보조 계정의 텍스트 대화로 Gemini 답장을 생성하며, 로컬에서 저장된 답장 설정이 있으면 적용하고 없으면 미리보기의 임시 안내를 사용한다. 대화 텍스트는 Gemini에 전달된다.
- 중복 전송 방지에 필요한 메시지 ID와 시험 상태는 PC 임시 폴더에 보관하며 DM 본문은 저장하지 않는다. 실제 DM 시험은 개발 서버와 Node 24에서만 제공한다. 보조 인스타그램 계정에서 고정 답장과 Gemini가 생성한 실제 답장을 각각 받은 것을 사용자가 확인했다.

### 인스타그램 공동게시물과 DM 운영 준비

**2026-12-19 공동게시물 예약 변경 운영 반영 완료** — `20261219033238_instagram_collaboration_schedule.sql`, `instagram-dm` 버전 12, 웹 `0991bf5`를 순서대로 반영했다. 기존 예약 주소와 두 예약 작업은 유지했다. ‘공동게시물 자동 수락과 답장’과 ‘일반 DM 자동 답장’을 따로 켜고 끈다. [배포 확인](LAUNCH_CHECK.md) 당시 두 자동화는 꺼져 있었고, 웹과 텔레그램 알림은 켜져 있었다. 배포 확인을 위해 설정을 바꾸지 않는다.

**2026-12-18 배포 기록** — `3f9f810` 웹 4곳과 `instagram-dm` 버전 9를 배포했다. DB 변경 `20261205165429`, `20261218053100`, `20261218065000`과 운영 예약 서버 연결을 마쳤다. 당시 자동 수락·DM 자동 답장·감사 DM과 하트는 모두 꺼 두었다.

- `@mompik_2026` 계정 연결, Meta의 메시지 구독과 `instagram_basic`, `instagram_manage_messages` 권한을 로컬 연결로 확인했다. 운영 서버의 토큰 유효성, 실제 알림 전달과 Gemini 유료 상태는 별도 확인한다. 관리자 웹은 `INSTAGRAM_AUTO_REPLY_ENABLED=true`, `META_APP_SECRET`, `META_INSTAGRAM_WEBHOOK_VERIFY_TOKEN`, `NEXT_PUBLIC_SUPABASE_URL`을 사용한다. 콜백은 `https://admin.mompik.com/api/instagram/webhook`이다.
- Supabase 함수에 `META_APP_SECRET`, `META_INSTAGRAM_ACCOUNT_ID`, `META_INSTAGRAM_ACCESS_TOKEN`, `GEMINI_API_KEY`가 필요하다. 운영 답장 모델은 관리자 설정을 따른다. 관리자 웹에는 서비스 키를 넣지 않는다.
- [Meta 공동게시물 문서](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/collaboration)의 계정별 24시간 조회 300회·수락 또는 거절 50회 제한을 고려해 한 번에 최대 3페이지를 조회하고 예약 한 번에 최대 5건을 수락한다. 남은 초대는 다음 예약에 확인한다. 알림·수동 조회와 다른 도구도 사용량에 영향을 준다. 수락 결과가 불확실한 게시물은 직접 확인한다.
- [Supabase 예약 실행](https://supabase.com/docs/guides/functions/schedule-functions)에 사용하는 주소는 각 DB의 프로젝트 참조값이 설정된 뒤에만 생성된다. 서명은 작업별로 2분간 유효하다. 예약 요청은 서명만 전달하며 장기 비밀값을 대기열에 넣지 않는다. 운영 DB를 복제할 때는 예약 작업을 먼저 중단하고 대상 참조값과 서명용 비밀을 초기화한다.

#### 새 환경에 적용하는 순서와 운영 스위치

> 2026-12-31부터 CLI 기본 연결은 개발 DB다. 아래 명령을 운영에 쓸 때는 `--remote` 를 `--remote=otbegcnauueufxlrsxqo` 로 바꾸고, `supabase functions deploy`·`supabase secrets set` 에도 같은 값을 붙인다. 인스타그램은 개발 DB에 연결하지 않는다.

1. `supabase migration list --remote`와 `supabase db push --remote --include-all --dry-run`으로 대기 변경과 순서를 확인한다. 이전 예약 SQL을 이미 사용한 환경에는 새 주소 칸과 서명 함수가 별도로 필요하다.
2. 변경을 검토한 뒤 `supabase db push --remote --include-all`로 적용하고 `supabase db advisors --remote --type security`로 확인한다. 초기 `project_ref`는 비어 있어 예약 서버를 호출하지 않는다. 관리자만 스위치를 바꿀 수 있고, 서버가 활성화 시각과 마지막 예약 처리 시각을 관리한다.
3. `supabase functions deploy instagram-dm`으로 예약 처리 코드를 반영한다. 서명 검증을 사용하므로 `supabase/config.toml`의 `verify_jwt = false`를 유지한다. 관리자 웹 및 구매자 개인정보 안내도 반영하고 실제 주소에서 확인한다. DB는 메시지 본문이나 게시물 사진을 보관하지 않는다. 처리 식별자·시각·결과는 14일 경과 후 매시간 지운다.
4. 새 환경은 대상 프로젝트를 확인하고 DB 관리 권한으로 `public.instagram_dm_scheduler_secret`의 단일 행에 **그 환경의** `project_ref`만 설정한다. 참조값은 소문자·숫자 20자다. 격리 시험 환경은 항상 NULL로 둔다. `dm` 작업은 한국 시간 08시부터 23시 59분까지 매분 오늘의 다섯 예약 시각을 확인한다. `collaboration` 작업은 15분마다 연결 상태와 알림용 초대만 확인하며 수락이나 DM 발송을 하지 않는다.
5. 관리자 웹의 인스타그램 메뉴에서 연결 시각과 오늘의 답장 시간 5개를 확인한다. **운영 스위치는 전체 대상에 적용된다.** 자동 수락은 기존 대기 초대까지 모든 계정에 적용된다. DM은 꺼진 동안 들어온 24시간 이내 텍스트도 처리한다. 각각 켜기 전에 운영 범위를 확인한다. 중단할 때는 해당 스위치를 끈다. 이미 요청한 수락·전송은 되돌릴 수 없다.
   - **공동게시물 자동 수락과 답장**을 켜면 다음 예약 시간부터 초대를 수락하고 바로 첫 DM을 보낸다. 일반 DM 자동 답장이 꺼져 있어도 작동한다. 같은 계정의 초대를 함께 수락하면 가장 최근 게시물 본문에 한 번만 반응한다. 게시 시각을 비교할 수 없거나 본문이 없으면 첫 DM은 건너뛴다. 초대자와 일치하는 1대1 대화에서 최근 24시간 내 마지막 메시지를 상대가 보낸 것이 확인돼야 한다. 전송 결과가 불확실하면 재발송하지 않는다.
   - 첫 DM의 발신 번호와 대화 상대가 일치하는 후속 메시지는 다음 예약 시간에 모아 처리한다. 질문은 한 번 답하고 새 발신 번호로 연결을 이어간다. 질문이 없으면 [Meta 메시지 반응](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api/)으로 마지막 메시지에 하트만 남긴다. 관리자가 먼저 답장한 건은 건너뛴다. 연결 정보는 수락 시도 기록과 함께 14일 후 정리된다.
   - **일반 DM 자동 답장**은 공동게시물 후속 대화를 제외한 미답변 텍스트를 처리한다. 한쪽을 끄더라도 다른 쪽은 그대로다. 꺼진 쪽의 대화는 ‘지금 답장’에서 따로 처리할 수 있다.
6. 로컬 반복 검사는 `deno test --config supabase/functions/instagram-dm/deno.json --frozen supabase/functions/instagram-dm supabase/functions/_shared/instagram-dm-schedule_test.ts`와 격리 DB의 `scripts/check-instagram-automation.sql` 및 `scripts/check-instagram-alerts.sql`을 사용한다. SQL 시험은 테스트 회원을 만들고 끝에 되돌린다. 대상 참조값이 있으면 진행하지 않는다.

### 인스타그램 지금 답장 (2026-12-19 운영 배포)

- 운영에는 `20261218173000_instagram_admin_alerts.sql`과 `20261218181855_instagram_reply_now.sql`이 모두 적용됐다. 보안 검사 후 알림 전용 설정 4개와 `instagram-dm` 버전 11, 웹 4곳의 `defe98f`를 순서대로 반영했다. 기존 자동화 스위치와 예약 서버 주소는 유지했다. [운영 검증 기록](LAUNCH_CHECK.md)
- 기존 함수의 `/instagram-dm/reply-now` 경로는 관리자 웹의 로그인 토큰으로 사용자와 `is_admin`을 확인한다. 사용자 확인에는 Supabase가 제공하는 공개 키를 쓴다. DB의 두 처리 함수는 서버 전용이다. 운영 브라우저 주소는 `https://admin.mompik.com`으로 한정한다.
- 개발 화면의 **지금 답장**은 예시다. 운영 화면은 **공동게시물 초대**와 **대기 DM** 각각 목록을 읽고 체크한 항목 또는 불러온 전체를 처리한다. 실제 공개와 발송은 실행 확인 후 시작된다. 목록 조회만으로 수락이나 답장을 실행하지 않는다.
- 한 번에 계정 하나씩 처리하므로 완료할 때까지 화면을 열어 둔다. 결과가 불확실하거나 사용량 제한을 만나면 중단한다. 이미 수락한 게시물은 그대로 유지한다. 결과 확인이 필요한 경우 인스타그램에서 먼저 확인한다.

### 인스타그램 운영 알림 연결 (2026-12-19 운영 배포)

현재 운영 환경은 아래 1~3단계를 마쳤다. 같은 봇과 기기 설정을 유지할 때는 4단계부터 확인한다. 배포 시 두 채널과 미리보기는 모두 꺼 두었다.

1. 맘픽 전용 텔레그램 봇을 [@BotFather](https://t.me/BotFather)에서 `/newbot`으로 만든다. PC에서 저장소 루트의 `npm.cmd run instagram:alerts`를 실행하고 숨겨진 입력란에만 토큰을 붙여 넣는다. 5분 안에 아래 방법 중 하나로 본인의 개인 대화를 연결한다. 토큰·링크·코드는 공유하지 않는다. 다른 웹훅이 연결된 봇은 사용할 수 없으며 이 도구는 알림을 보내지 않는다.
   - PC에서 터미널에 뜨는 일회용 링크를 열고 텔레그램에서 **시작**을 누른다.
   - 휴대폰에서 연결하거나 `/start`만 보이면 터미널에 표시된 봇의 개인 대화로 **12자리 일회용 코드만** 보낸다. 봇 토큰은 텔레그램에 보내지 않는다.
2. 이 도구는 Git에서 제외된 `local-data/instagram-alerts/.env.local`에만 봇 토큰·개인 대화 번호·웹 푸시 키를 둔다. 웹만 준비하려면 `npm.cmd run instagram:alerts -- --web-only`를 사용한다. 기존 키는 유지한다. 다른 PC에서 새 키로 바꾸면 기기마다 푸시를 해제하고 다시 등록해야 한다. 토큰이 노출되면 BotFather에서 폐기하고 재발급한다.
3. 운영 반영을 요청받으면 연결 프로젝트를 확인하고 대기 중인 DB 변경을 검토한다. `20261218173000_instagram_admin_alerts.sql` 적용과 보안 검사 후 `supabase secrets set --env-file local-data/instagram-alerts/.env.local`, `supabase functions deploy instagram-dm` 순서로 반영한다. 관리자 웹도 배포한다. 전용 파일 외의 다른 환경 파일은 업로드하지 않는다. 브라우저에 비밀 키를 넣지 않는다. 운영 웹훅 전달 환경 변수 `INSTAGRAM_AUTO_REPLY_ENABLED=true`는 수신에 필요하다. 관리자 화면의 자동 답장 스위치는 별개다.
4. 기존 예약 서버가 15분마다 알림 연결 설정 유무를 갱신한다. [관리자 인스타그램](https://admin.mompik.com/instagram#alerts)의 **운영 알림**에서 받을 항목을 고르고 필요한 채널만 켠다. 전체 관리자에 공통이다. **관리자 웹**을 켜면 웹 기록이 쌓인다. 휴대폰과 PC에서 각각 **이 기기 푸시 받기**를 눌러 허용한다. iPhone은 iOS 16.4 이상에서 Safari 공유 메뉴로 홈 화면에 추가하고 그 아이콘으로 연다. 관리자 로그아웃 시 해당 브라우저의 구독을 해제한다.
5. **텔레그램**은 별도 스위치로 켠다. 보낸 답장 미리보기는 기본 꺼짐이며 켜면 보낸 글 최대 300자와 확인 가능한 상대 계정명이 개인 대화로 전달된다. 외부 대화 기록은 맘픽 DB의 자동 삭제 대상이 아니다. **초대 도착**은 기존 대기 초대도 처음 조회할 때 알린다. 새 텍스트 DM은 웹훅으로 받고 답장 발송은 맘픽 서버가 성공을 확인한 경우에만 알린다. 관리자 웹의 **지금 답장**도 포함한다. 인스타그램 앱에서 직접 보낸 답장은 제외한다.
6. 같은 처리에서 발생한 여러 건은 한 번으로 묶는다. 최근 기록은 최대 12건을 표시하며 1분마다 새로 확인한다. 실패나 결과 확인 중인 알림은 중복을 막기 위해 자동 재발송하지 않는다. 전송 상태는 알림 서비스가 요청을 받은 결과이며 실제 열람 여부는 알 수 없다. 인스타그램 자동 수락·발송과 무관하게 알림만 끌 수 있다.

## 판매자 웹 (`apps/seller`)
- 비밀 값: `apps/seller/.env.local` — 관리자 웹과 같은 두 공개 값 (`.env.example` 참고).
- 내 컴퓨터에서: 맨 위 폴더에서 `npm run seller` → http://localhost:3002
- **Vercel 배포 완료**: 프로젝트 `mompik-seller`, Root Directory `apps/seller`, 주소 https://seller.mompik.com. GitHub `main` 자동 배포.
- 배포 주소에서 seed01 로그인·현재 업체 상태(반려) 안내를 실제 Chrome 으로 확인(2026-11-16). 상품·사진·배송 처리는 관리자 웹에서 테스트 업체를 활동으로 바꾼 뒤 검증 필요.

## 대표 페이지 (`apps/web`)
- 내 컴퓨터에서: 맨 위 폴더에서 `npm run web` → http://localhost:3000
- 환경 변수: Vercel 에 `NEXT_PUBLIC_APP_WEB_URL=https://app.mompik.com`, `NEXT_PUBLIC_SELLER_SIGNUP_URL=https://seller.mompik.com/signup` 등록 완료. 로컬에서 생략하면 아직 코드 기본값은 옛 EAS 미리보기·입점 준비 중이므로, 현재 주소로 확인하려면 두 값을 설정한다.
- 입점 안내 방문 집계에는 구매자 웹과 같은 Supabase URL·publishable 키를 사용한다. Vercel `mompik-web` Production의 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`에 등록한다. 구매자 웹과 입점 안내 주소로 실제 방문했을 때 집계된다.
- **Vercel 배포 완료**: 프로젝트 `mompik-web`, Root Directory `apps/web`, 주소 https://mompik.com. GitHub `main` 자동 배포.

## 예시 데이터
- `npm run seed` (맨 위 폴더). 가짜 회원 비밀번호는 `scripts/seed-accounts.local.json`(Git 제외).

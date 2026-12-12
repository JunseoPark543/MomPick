# 울베베 채팅 에이전트 구현 메모

## 목표

구매자 웹의 울베베 탭에서 채팅으로 커뮤니티 글과 중고 매물을 작성한다. 마켓 검색·주문은 향후 확장 대상으로 남긴다. 부모가 게시를 요청하면 필요한 정보를 모아 초안을 보여 주고, 부모가 확인 버튼을 누른 뒤 등록한다. 실제 등록 결과를 받은 경우에만 완료됐다고 답한다.

## 확인한 조건

- `app_settings.ulbebe_chat_enabled`가 켜졌을 때만 채팅할 수 있고, 꺼졌거나 상태를 확인하지 못하면 준비 중 화면을 보여준다. 기본값은 꺼짐이다. 기존 관리자 권한과 작업 기록으로 스위치를 관리한다.
- AI 서버는 요청마다 스위치를 확인하고, 꺼진 동안에는 새 AI 요청과 이용 횟수 차감을 막는다. 이미 처리 중인 요청은 끝날 수 있다.
- 커뮤니티 글은 게시판, 말머리, 제목과 내용이 필요하며 동네·글쓴이는 서버가 설정한다.
- 중고 매물은 사진 한 장 이상, 제목, 분류, 가격과 상품 상태가 필요하다. 사진은 기존 `used-images` 경로와 권한 정책을 사용한다.
- 첨부한 물품 사진 한 장을 기기에서 JPEG로 다시 만들어 Google Gemini에 전달하고, 보이는 물품으로 판매글을 작성한다. 사진만으로 가격이나 사용 상태를 정하지 않는다. 사람이나 개인정보가 나온 사진은 올리지 않도록 화면에 안내한다.
- 게시와 매물 등록은 로그인 회원의 기존 권한을 사용한다. 관리자 또는 서비스 역할로 회원을 가장하지 않는다.
- 사용자에게 불필요한 사실이나 상품 상태·가격을 AI가 임의로 채우지 않는다. 빠진 정보는 대화로 묻는다.

## 구현 순서

1. 기존 Gemini 서버 연결 방식을 참고해 로그인 검사, 입력 크기 제한, 사용자별 사용 한도와 비밀 키 분리를 갖춘 채팅 서버를 만든다. 대화 처리에 사진·건강정보가 포함될 수 있으므로 전송·보관 범위 안내와 삭제 정책을 정한다.
2. 울베베 화면에 채팅과 사진 첨부를 만들고, 세션 변경 시 대화·사진 초안을 초기화한다.
3. 커뮤니티 글 작성 의도를 파악하고 필요한 항목을 채운다. 회원이 게시를 요청했을 때 기존 게시 권한으로 등록하고 결과 링크를 보여준다.
4. 중고 판매 의도를 파악하고 사진, 가격, 상태 등 빠진 항목을 질문한다. 사진을 기존 저장소에 올리고 본인 권한으로 매물을 등록한다.
5. 중복 게시·응답 유실·사진 업로드 실패·로그아웃·권한 거부·모델 오류를 검증한다. 중복 요청과 재시도에 대한 서버 측 식별과 결과 확인 방식을 마련한다.
6. 마켓 검색과 실제 결제는 각각 별도 기능으로 연결한다. 현재 마켓 결제는 데모다.

## 배포 전 확인

테스트 계정과 모의 AI 응답으로 로컬 검증한다. 운영에 설치해도 스위치는 기본 꺼짐이며, 일반 회원 사용 전 개인정보 고지와 사진 처리 방식을 검토한다. 대화에서 어린이 실명·사진·건강정보를 영구 기억하지 않는 기존 개인정보 원칙을 유지한다.

## 로컬 실행 준비 (운영 DB에 적용하지 않음)

사용자는 C: 여유 공간이 부족하므로 맘픽 관련 대용량 데이터를 E:에 두기를 원한다. Docker Desktop의 **Settings → VM resources → Disk image location**을 `E:\mompick\local-data\docker`로 지정했고 실제 데이터가 E:에 저장되는 것을 2026-12-12 확인했다. 이 위치는 Docker 전체에 적용된다. `local-data/.gitignore`는 Docker 데이터를 Git에서 제외한다. npm 프로젝트 캐시는 각 실행 위치의 `node_modules/.cache/npm`에 저장되어 E:에 남는다. Docker 프로그램과 Windows의 일부 시스템·설정 파일은 C:에 있을 수 있다.

**저장소 최상위에서 바로 `supabase start`를 실행하지 않는다.** 기존 인스타그램 예약 마이그레이션에 운영 서버 주소가 들어 있어 로컬 DB에서도 운영 서버에 예약 요청을 보낼 수 있다. 아래 준비 도구는 변경 파일을 별도 폴더로 복사하면서 그 예약 요청 한 가지만 제외한다. 나머지 DB 구조는 그대로이며 운영 DB는 변경하지 않는다. 처음 한 번 컴퓨터 전용 Docker 네트워크를 만든 뒤, 격리된 폴더에서 시작한다.

```powershell
node scripts/prepare-ulbebe-local.mjs
docker network create --driver bridge --opt 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' mompick-ulbebe-local
npx supabase start --workdir local-data/ulbebe-sandbox --network-id mompick-ulbebe-local
```

네트워크가 이미 있으면 `docker network create`는 건너뛴다. **이 PC의 Docker Desktop 4.102에서는 위 전용 네트워크를 지정해도 `docker port supabase_kong_mompick_ulbebe_local`에 `0.0.0.0:54321`과 `[::]:54321`이 표시됐다.** 그래서 일반적인 시작 방법으로는 AI 서버를 켜지 않는다. 2026-12-12 사용자 체험 때는 이 PC의 임시 도구 `local-data/docker-local-proxy.mjs`로 모든 컨테이너 포트를 `127.0.0.1`에 직접 묶고 실제 접속 범위를 확인한 뒤 실행했다. 임시 도구는 Git에 없으며, 다음에 사용할 안정적인 방법은 별도로 마련해야 한다. 테스트 계정과 동네·아이 월령은 별도로 설정한다. 실제 로컬 DB와 Google Gemini로 가상 대화·게시를 검증했다.

`local-data/ulbebe-sandbox/supabase/functions/.env.local`을 개인 PC에서만 만들고 다음 값을 넣는다. 키를 문서나 Git에 기록하지 않는다. Google에 대화 텍스트가 전달되며 API 사용 요금이 발생할 수 있다.

```text
ULBEBE_CHAT_ENABLED=true
GEMINI_API_KEY=개인의_Gemini_키
```

한 터미널에서 `npx supabase functions serve ulbebe-agent --workdir local-data/ulbebe-sandbox --env-file local-data/ulbebe-sandbox/supabase/functions/.env.local`을 실행한다. 다른 PowerShell 터미널에서 아래 설정을 넣고 `npm run web --workspace @mompick/mobile`을 실행한다. 공개 키에는 `npx supabase status --workdir local-data/ulbebe-sandbox`가 보여 주는 **로컬 publishable 또는 anon 키**만 넣는다. 운영 Supabase 키·운영 주소를 쓰지 않는다.

```powershell
$env:EXPO_NO_DOTENV='1'
$env:EXPO_PUBLIC_SUPABASE_URL='http://127.0.0.1:54321'
$env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY='로컬_공개_키'
npm run web --workspace @mompick/mobile
```

기존 `.env.local`을 덮어쓰지 않도록 현재 터미널에서만 설정한다. 로컬 DB에서도 관리자가 울베베를 켜야 한다. 대화는 화면에만 유지되고 요청할 때 최근 내용과 첨부한 물품 사진이 Gemini에 전달된다. 사진은 기기에서 크기 제한과 JPEG 재인코딩을 거치며, 등록하면 기존 중고 사진 저장소에도 올라간다. 게시 결과가 불확실하면 화면 입력을 잠그며, 사용자는 게시판이나 내 거래에서 중복 여부를 확인해야 한다.

## 남은 검증

- 완료(2026-12-12): 운영 호출 예약 한 가지만 제외한 로컬 마이그레이션, 회원 권한과 사진 저장소, 사용량 한도 및 동일 요청 중복 방지를 확인했다. `scripts/check-ulbebe-local.sql`과 `scripts/check-ulbebe-local.mjs`는 격리된 로컬 DB에서만 사용한다.
- 완료(2026-12-12): 가상의 시험 계정과 실제 Gemini 응답으로 여러 번 대화하고 구매자 웹에서 글·사진 매물을 게시해 확인했다. Google 호출에는 가상의 시험 데이터만 사용했다. 실제 사용자와 다양한 대화 표현에 대한 확인은 더 필요하다.
- 완료(2026-12-12): 가상 물품 사진만 보냈을 때 실제 Gemini가 물품을 식별하고 자동 게시하지 않는지, 가격·상태와 게시 요청을 받은 뒤 사진이 포함된 판매글을 생성하는지 구매자 웹에서 확인했다. 잘못된 사진과 사진 크기 제한도 모의 시험했다.
- 운영 DB에 울베베 DB 변경 3건을 반영할 때는 그보다 앞선 인스타그램 예약 변경을 함께 실행하지 않도록 별도 작업 폴더에서 적용 목록을 먼저 확인한다. 로컬에서 생성한 공통 타입에는 아직 운영에 적용하지 않은 인스타그램 예약 구조도 포함된다.
- 일반 회원에게 켜기 전 개인정보 고지·보관 정책 및 실제 환경 검증을 별도로 진행한다.

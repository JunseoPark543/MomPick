// 구매자 웹 내보내기 결과와 가상 회원만 사용한다. 실행 방법은 docs/LAUNCH_CHECK.md 참고.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright');
const root = path.resolve(process.argv[2] ?? 'apps/mobile/dist');
assert.ok(existsSync(path.join(root, 'my.html')), '먼저 구매자 웹을 내보내 주세요.');
const origin = 'https://buyer.invalid';
const id = '10000000-0000-4000-8000-000000000001';
const profile = {
  id, nickname: '점검회원', level: 4, neighborhood_code: '1111111111',
  neighborhood: { sigungu: '강서구', dong: '가양동' },
};

async function checkLaunch(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  const problems = [];
  const buyerId = '20000000-0000-4000-8000-000000000001';
  let child = true;
  let district = profile.neighborhood_code;
  let signups = 0;
  let sent = 0;
  let reported = false;
  let traded = false;
  const chat = '30000000-0000-4000-8000-000000000001';
  const uploaded = id + '/demo.jpg';
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(ok, denied) {
        if (window.allowLocation) ok({ coords: { longitude: 126.978, latitude: 37.5663, accuracy: 20 } });
        else denied(new Error('denied'));
      },
    } });
  });
  // 이 검사는 외부 요청을 전송하지 않는다. 예상하지 않은 요청도 통과시키지 않는다.
  await context.routeWebSocket('**/*', ws => {
    if (new URL(ws.url()).pathname !== '/realtime/v1/websocket') problems.push('예상하지 않은 실시간 연결');
  });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'blob:' && url.origin === origin) return route.continue();
    const pathname = decodeURIComponent(url.pathname);
    if (url.origin === origin && request.method() === 'GET') {
      const screen = /^\/legal\/(terms|privacy)$/.test(pathname) ? '/legal/[doc]' :
        pathname.startsWith('/profile/') ? '/profile/[field]' :
          pathname.startsWith('/chat/') ? '/chat/[roomId]' : pathname;
      const file = path.resolve(root, '.' + (screen === '/' ? '/index' : screen));
      if (file.startsWith(root + path.sep)) {
        const target = existsSync(file + '.html') ? file + '.html' : file;
        if (existsSync(target)) return route.fulfill({ path: target });
      }
    } else if (url.hostname.endsWith('.supabase.co')) {
      assert.doesNotMatch(request.url() + (request.postData() ?? ''), /126\.978|37\.5663/);
      switch (request.method() + ' ' + pathname) {
        case 'GET /storage/v1/object/public/used-images/' + uploaded:
          return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
        case 'GET /rest/v1/chat_rooms':
          return route.fulfill({ json: [{id:chat,seller_id:id,buyer_id:buyerId,buyer:{nickname:'시험 구매자'},item:{
            id:chat,title:'테스트 용품',price:12000,status:'selling',image_paths:[uploaded],safe_pay_available:true}}] });
        case 'GET /rest/v1/chat_messages':
          return route.fulfill({ json: [{id:1,room_id:chat,sender_id:buyerId,body:'https://example.invalid',created_at:new Date().toISOString()}] });
        case 'POST /rest/v1/chat_messages':
          sent++;
          return route.fulfill({json:{id:sent+1, ...request.postDataJSON(),sender_id:id,created_at:new Date().toISOString()}});
        case 'POST /rest/v1/reports':
          reported = request.postDataJSON().reason === 'fraud' && request.postDataJSON().chat_room_id === chat;
          return route.fulfill({status:201,body:''});
        case 'POST /rest/v1/rpc/complete_used_trade':
          assert.deepEqual(request.postDataJSON(), {p_room_id:chat,p_method:'direct'});
          traded = true;
          return route.fulfill({json:0});
        case 'GET /rest/v1/neighborhoods':
          return route.fulfill({ json: [{ code: '1114055000', sigungu: '중구', dong: '명동' }] });
        case 'PATCH /rest/v1/profiles':
          district = request.postDataJSON().neighborhood_code;
          return route.fulfill({ status: 204 });
        case 'POST /auth/v1/signup': {
          const body = request.postDataJSON();
          assert.ok(body.data.adult_confirmed && body.data.terms_agreed);
          assert.ok(body.code_challenge);
          assert.equal(url.searchParams.get('redirect_to'), origin+'/login');
          signups++;
          return route.fulfill({json:{id, identities:[{provider:'email'}]}});
        }
        case 'POST /auth/v1/logout':
          return route.fulfill({ status: 204 });
        case 'POST /auth/v1/token':
          return route.fulfill({ json: {
            user: { id, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} },
            access_token: 'local-test', refresh_token: 'local-test', token_type: 'bearer', expires_in: 3600,
          } });
        case 'GET /rest/v1/profiles':
          return route.fulfill({ json: { ...profile, neighborhood_code: district,
            neighborhood: !district ? null : district === profile.neighborhood_code ? profile.neighborhood : { sigungu:'중구', dong:'명동' } } });
        case 'GET /rest/v1/children':
          return route.fulfill({ json: child ? [{ birth_month: '2026-06-01' }] : [] });
        case 'GET /rest/v1/user_coupons': {
          const expires_at = new Date(Date.now() + 86400000).toISOString();
          const coupon = (id, name, kind, grant_level) => ({
            id, expires_at, used_at: null, template: { name, kind, grant_level, value: 10, min_order: 0 },
          });
          return route.fulfill({ json: [
            coupon('1', '일반 쿠폰', 'market_free_shipping', null),
            coupon('2', '숲 맘 할인', 'used_fee_percent', 4),
            coupon('3', '살균 쿠폰', 'sterilization_percent', null),
          ] });
        }
        case 'GET /rest/v1/posts':
        case 'GET /rest/v1/used_items':
          return route.fulfill({ json: [] });
      }
    }
    console.error('차단한 시험 요청', request.method(), pathname);
    problems.push(request.method() + ' ' + pathname);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(35000);
  page.on('pageerror', (error) => problems.push(error.message));
  const open = (route) => page.goto(origin + route);
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor();
  const tab = (name) => page.locator('a[role="tab"][href="/' + name + '"]').click();
  const checkHidden = async () => assert.doesNotMatch(
    await page.locator('body').innerText(),
    /등급|Lv\.|씨앗 맘|싹트 맘|나무 맘|숲 맘|키즈카페|샘플박스|살균|수거 주소|주문·정기 구독 내역/,
    page.url(),
  );
  for (const [doc, title] of [['terms', '이용약관'], ['privacy', '개인정보처리방침']]) {
    await open('/legal/' + doc);
    await see(title);
    await checkHidden();
  }
  await open('/signup');
  await see('가입하기');
  await page.getByLabel('이메일',{exact:true}).fill('qa@example.invalid');
  await page.getByLabel('비밀번호',{exact:true}).fill('local-test');
  await page.getByLabel('비밀번호 확인',{exact:true}).fill('local-test');
  const signup = () => page.getByRole('button',{ name:'가입하기', exact:true }).click();
  await signup();
  await see('맘픽은 만 19세 이상 보호자만 가입할 수 있어요.');
  await page.getByText('만 19세 이상 성인 보호자입니다',{exact:true}).click();
  await signup();
  await see('이용약관과 개인정보 처리에 동의해 주세요.');
  assert.equal(signups,0);
  await page.getByText('이용약관 및 개인정보 처리에 동의합니다',{exact:true}).click();
  await signup();
  await see(/가입 확인 메일을 확인해 주세요/);
  assert.equal(signups,1);
  await open('/grades');
  await page.waitForURL('**/home');
  await see('동네 인기 글');
  await checkHidden();
  await open('/community');
  await see('맘픽 동네모임');
  await see('아직 글이 없어요. 첫 이야기를 들려주세요.');
  await checkHidden();
  await tab('used');
  await see('직접 등록하기');
  await checkHidden();
  await tab('market');
  await see('마켓 준비 중이에요');
  await checkHidden();
  await tab('my');
  await page.getByLabel('이메일', { exact: true }).fill('qa@example.invalid');
  await page.getByLabel('비밀번호', { exact: true }).fill('local-test');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.waitForURL('**/home');
  await see(/개월 동기 인기 글/);
  await checkHidden();
  await tab('my');
  await see(profile.nickname);
  for (const label of ['내 정보 수정 (닉네임·아이·동네)', '쿠폰함', '중고 채팅·거래', '설정 (차단 목록, 약관, 회원 탈퇴)', '로그아웃']) {
    await see(label);
  }
  await checkHidden();
  await page.getByText('쿠폰함', { exact: true }).click();
  await see('쓸 수 있는 쿠폰 1장');
  await see('중고 직거래는 쿠폰 없이도 수수료가 없어요.');
  await see('일반 쿠폰');
  await see('맘픽 혜택 쿠폰');
  await see('10% 할인');
  await checkHidden();

  for (const route of ['/orders?done=order', '/sterilize/history', '/sterilize/new', '/perks', '/grades', '/level-up?level=4']) {
    await open(route);
    await page.waitForURL('**/home');
    await see(/개월 동기 인기 글/);
    await checkHidden();
  }
  for (const route of ['/checkout', '/subscribe']) {
    await open(route);
    await page.waitForURL('**/market');
    await see('마켓 준비 중이에요');
  }
  const press = (text) => page.getByText(text, { exact: true }).first().click();
  await open('/used/new');
  await see(/수수료 없는 직거래만 가능해요/);
  assert.doesNotMatch(await page.locator('body').innerText(), /안전결제|모의 결제/);
  await open('/chat/' + chat);
  await see('대화 신고');
  await see('상대 차단');
  const draft=page.getByPlaceholder('메시지 보내기');
  await draft.fill('카톡으로 연락해주세요');
  await see(/다른 메신저로 이동/);
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByLabel('보내기', {exact:true}).click();
  assert.equal(sent,0);
  await draft.fill('오후 2시에 만나요');
  await page.getByLabel('보내기', {exact:true}).click();
  await see('오후 2시에 만나요');
  assert.equal(sent,1);
  await press('대화 신고');
  await press('거래 사기·외부 결제 유도');
  await page.getByRole('button', {name:'신고하기', exact:true}).click();
  await see('신고가 접수됐어요');
  assert.equal(reported,true);
  await press('닫기');
  await press('거래 완료');
  assert.doesNotMatch(await page.locator('body').innerText(), /안전결제|모의 결제/);
  page.once('dialog', dialog => dialog.accept());
  await press('만나서 직거래 (수수료 없음)');
  await see(/거래가 완료된 매물/);
  assert.equal(traded,true);
  child = false;
  district = null;
  await open('/onboarding');
  await press('출산 전이거나 나중에 입력할게요');
  await press('현재 위치로 동네 찾기');
  await see(/위치를 확인하기 어려워요/);
  await page.evaluate(() => { window.allowLocation = true; });
  await press('현재 위치로 동네 찾기');
  await see(/현재 위치로 찾은 동네예요/);
  await press('명동에서 시작하기');
  await page.waitForURL('**/home');
  await see('동네 인기 글');
  assert.equal(district, '1114055000');
  assert.doesNotMatch(await page.locator('body').innerText(), /개월 동기/);
  await open('/community');
  await press('동기 모임');
  await see('아이 출생 연월 등록하기');
  await press('우리 동네에서 이야기하기');
  await see('아직 글이 없어요. 첫 이야기를 들려주세요.');
  await open('/my');
  await press('로그아웃');
  await see('로그인');
  await open('/my');
  await see('로그인');
  assert.doesNotMatch(await page.locator('body').innerText(), /점검회원/);
  assert.deepEqual(problems, [], '브라우저 오류 또는 예상하지 않은 요청이 있습니다.');
}

const browser = process.env.BUYER_WEBKIT === '1' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
try {
  await checkLaunch(browser);
  console.log('가입 동의와 이메일 연결, 예비 부모, 위치 거절과 허용, 경고와 신고, 직거래, 기존 공개 범위 확인 완료');
} finally {
  await browser.close();
}

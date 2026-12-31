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
  const guide = '20000000-0000-4000-8000-000000000001';
  const welcome = '/welcome?partner=' + guide;
  let child = true;
  let district = profile.neighborhood_code;
  let redeemed = 0;
  let signups = 0;
  let attributed = false;
  let sent = 0;
  let reported = false;
  let traded = false;
  let photos = 0;
  let listing;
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
        case 'POST /functions/v1/upload-used-photo': {
          assert.equal(request.headers()['content-type'], 'image/jpeg');
          const bytes = request.postDataBuffer();
          assert.equal(bytes.readUInt16BE(0), 0xffd8);
          assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9);
          photos++;
          return route.fulfill({ json: { path: uploaded } });
        }
        case 'POST /rest/v1/used_items':
          listing = request.postDataJSON();
          return route.fulfill({ status: 400, json: { code: 'P0022', message: '시험용 제한' } });
        case 'DELETE /storage/v1/object/used-images':
          return route.fulfill({ json: [] });
        case 'GET /storage/v1/object/public/used-images/' + uploaded:
          return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
        case 'GET /rest/v1/products':
          assert.equal(url.searchParams.get('category'), 'eq.babyfood');
          return route.fulfill({ json: [{
            id:'40000000-0000-4000-8000-000000000001', name:'시험 소고기 이유식', description:'', category:'babyfood',
            seller_id:guide, seller:{name:'시험 업체'}, price:9000, original_price:10000, image_url:null,
            icon:'nutrition-outline', tint:'#FFF3DE', rating:4.8, review_count:12, delivery_label:'무료배송', stock:0,
            is_deal:false, deal_opens_at:null, deal_ends_at:null, early_access:false, subscribable:false }] });
        case 'GET /rest/v1/chat_rooms':
          return route.fulfill({ json: [{id:chat,seller_id:id,buyer_id:guide,buyer:{nickname:'시험 구매자'},item:{
            id:chat,title:'테스트 용품',price:12000,status:'selling',image_paths:[uploaded],safe_pay_available:true}}] });
        case 'GET /rest/v1/chat_messages':
          return route.fulfill({ json: [{id:1,room_id:chat,sender_id:guide,body:'https://example.invalid',created_at:new Date().toISOString()}] });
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
        case 'POST /rest/v1/rpc/open_partner_guide':
          return route.fulfill({ json: [{ name:'시험 기관', notice:'환영합니다', district:'강서구', offer:'연습용 쿠폰', used_at:null }] });
        case 'POST /rest/v1/rpc/use_partner_offer':
          redeemed++;
          return route.fulfill({ json: '2026-12-22T02:00:00Z' });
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
        case 'POST /rest/v1/rpc/record_member_week':
          if (request.postDataJSON()?.p_partner === guide) attributed = true;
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
        // 맘픽 제휴 키즈카페는 공개된 곳이 없으면 영역을 숨긴다
        case 'GET /rest/v1/kids_cafes':
          return route.fulfill({ json: [] });
      }
    }
    console.error('차단한 시험 요청', request.method(), pathname);
    problems.push(request.method() + ' ' + pathname);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (error) => problems.push(error.message));
  const open = (route) => page.goto(origin + route);
  // 쌓인 화면 뒤에 숨은 같은 글자는 건너뛴다 (마켓 홈 → 목록)
  const see = (text) => page.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor();
  const tab = (name) => page.locator('a[role="tab"][href="/' + name + '"]').click();
  const checkHidden = async () => assert.doesNotMatch(
    await page.locator('body').innerText(),
    /등급|Lv\.|씨앗 맘|싹트 맘|나무 맘|숲 맘|키즈카페 이용권|샘플박스|살균|수거 주소|주문·정기 구독 내역/,
    page.url(),
  );
  for (const [doc, title] of [['terms', '이용약관'], ['privacy', '개인정보처리방침']]) {
    await open('/legal/' + doc);
    await see(title);
    await checkHidden();
  }
  await open(welcome);
  await see('시험 기관');
  await page.getByText('맘픽 시작하기', { exact: true }).click();
  await page.waitForURL('**/signup?partner=' + guide);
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
  await see('서울형 키즈카페');
  await see('은천동점');
  await see('시험 소고기 이유식');
  await page.getByLabel('마켓 검색').fill('대림2동');
  await see('서울형 키즈카페 1곳');
  await see('영등포구 대림2동점');
  await page.getByLabel('마켓 검색').fill('');
  await page.getByLabel('키즈카페, 서울형 27곳').click();
  await page.waitForURL('**/market/kids-cafes');
  await see('관악구 은천동점');
  await page.getByText('시립', { exact: true }).click();
  await see('시립 보라매공원점');
  await page.getByText('관악구 은천동점', { exact: true }).waitFor({ state: 'detached' });
  await page.getByLabel('지역 고르기, 지금 서울 전체').click();
  await page.getByText('강서구', { exact: true }).click();
  await see('시립 서울식물원점');
  await page.getByText('시립 보라매공원점', { exact: true }).waitFor({ state: 'detached' });
  await checkHidden();
  await page.goBack();
  await page.waitForURL('**/market');
  await page.getByLabel('이유식, 주문 준비 중').click();
  await page.waitForURL('**/market/babyfood');
  await see('시험 업체');
  await see('10%');
  await see('품절');
  await page.getByText('품절 제외', { exact: true }).click();
  await see('조건에 맞는 상품이 없어요.');
  await checkHidden();
  await page.goBack();
  await page.waitForURL('**/market');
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
    await see('서울형 키즈카페');
  }
  const press = (text) => page.getByText(text, { exact: true }).first().click();
  await open(welcome);
  await see('동기 모임 보기');
  page.once('dialog', dialog => dialog.dismiss());
  await press('직원과 함께 쿠폰 사용');
  assert.equal(redeemed, 0);
  page.once('dialog', dialog => dialog.accept());
  await press('직원과 함께 쿠폰 사용');
  await see(/사용 완료 ·/);
  assert.equal(redeemed, 1);
  await press('동기 모임 보기');
  await see('2026년 6월생 동기 모임');
  await open('/home');
  await press('졸업 용품 나눔');
  await see(/졸업 용품을 다음 가족/);
  await see('나눔할게요 (무료)');
  await press('카시트');
  await see('사고 이력이 없는 카시트예요');
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width=64;
    canvas.height=48;
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), press('0/10')]);
  await picker.setFiles({name:'test.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo,'base64')});
  await see('대표 사진');
  await page.getByPlaceholder('예: 절충형 유모차 팝니다').fill('시험 카시트');
  await press(/^(판매글 공개하기|등록하기)$/);
  await see('사용 기간과 리콜 여부를 확인해 주세요.');
  assert.equal(photos, 0);
  await page.getByPlaceholder('예: 6개월', { exact:true }).fill('세 달');
  await press('리콜 대상이 아님을 확인했어요');
  await press('사고 이력이 없는 카시트예요');
  await press(/^(판매글 공개하기|등록하기)$/);
  await see('신고 검토로 거래 이용이 일시 제한됐어요.').catch(async error => {
    console.error('시험 사진 처리 결과', {photos, problems, message:(await page.locator('body').innerText()).slice(-160)});
    throw error;
  });
  assert.equal(photos, 1);
  assert.ok(listing.recall_reviewed && listing.accident_free && listing.price === 0 && !listing.safe_pay_available);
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
  await see('중구 이웃에게 물어보세요');
  assert.equal(district, '1114055000');
  assert.doesNotMatch(await page.locator('body').innerText(), /개월 동기/);
  await press('이 질문으로 글쓰기');
  await page.locator('input[value*="산책하기 좋은 길"]').waitFor();
  await open('/community?board=cohort');
  await see('아이 출생 연월 등록하기');
  await press('우리 동네에서 이야기하기');
  await see('아직 글이 없어요. 첫 이야기를 들려주세요.');
  assert.ok(attributed, '같은 탭에서 제휴 QR 가입을 기록해야 합니다.');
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
  console.log('사진·이력·거래 제한, 채팅 경고·신고·직거래, 제휴 QR·쿠폰 사용, 출생 연월 건너뛰기, 위치 거절·허용, 첫 질문·동기·나눔, 마이·쿠폰함, 등급·살균 숨김, 약관·개인정보 안내, 마켓 검색·분류 및 직접 주소 이동 확인 완료');
} finally {
  await browser.close();
}

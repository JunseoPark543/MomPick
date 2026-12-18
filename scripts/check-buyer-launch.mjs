// 구매자 웹 내보내기 결과와 가상 회원만 사용한다. 실행 방법은 docs/LAUNCH_CHECK.md 참고.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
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
  // 이 검사는 외부 요청을 전송하지 않는다. 예상하지 않은 요청도 통과시키지 않는다.
  await context.routeWebSocket('**/*', () => problems.push('예상하지 않은 실시간 연결'));
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = decodeURIComponent(url.pathname);
    if (url.origin === origin && request.method() === 'GET') {
      const file = path.resolve(root, '.' + (pathname === '/' ? '/index' : pathname));
      if (file.startsWith(root + path.sep)) {
        const target = existsSync(file + '.html') ? file + '.html' : file;
        if (existsSync(target)) return route.fulfill({ path: target });
      }
    } else if (url.hostname.endsWith('.supabase.co')) {
      switch (request.method() + ' ' + pathname) {
        case 'POST /auth/v1/token':
          return route.fulfill({ json: {
            user: { id, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} },
            access_token: 'local-test', refresh_token: 'local-test', token_type: 'bearer', expires_in: 3600,
          } });
        case 'GET /rest/v1/profiles':
          return route.fulfill({ json: profile });
        case 'GET /rest/v1/children':
          return route.fulfill({ json: [{ birth_month: '2026-06-01' }] });
        case 'GET /rest/v1/grade_levels':
          return route.fulfill({ json: [{ level: profile.level, name: '숲 맘', rule: { all: [] } }] });
        case 'POST /rest/v1/rpc/refresh_my_level':
          return route.fulfill({ json: { level: profile.level, previous_level: profile.level, metrics: {} } });
        case 'GET /rest/v1/posts':
        case 'GET /rest/v1/used_items':
        case 'GET /rest/v1/user_badges':
          return route.fulfill({ json: [] });
      }
    }
    problems.push(request.method() + ' ' + pathname);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => problems.push(error.message));
  const open = (route) => page.goto(origin + route);
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor();
  const tab = (name) => page.locator('a[role="tab"][href="/' + name + '"]').click();
  await open('/community');
  await see('맘픽 동네모임');
  await tab('used');
  await see('직접 등록하기');
  await tab('market');
  await see('마켓 준비 중이에요');
  await tab('my');
  await page.getByLabel('이메일', { exact: true }).fill('qa@example.invalid');
  await page.getByLabel('비밀번호', { exact: true }).fill('local-test');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.waitForURL('**/home');
  await tab('my');
  await see(profile.nickname);
  await see('최고 등급이에요!');
  for (const label of ['내 정보 수정 (닉네임·아이·동네)', '쿠폰함', '중고 채팅·거래', '설정 (차단 목록, 약관, 회원 탈퇴)', '로그아웃']) {
    await see(label);
  }
  assert.doesNotMatch(await page.locator('body').innerText(), /주문·정기 구독 내역|살균 서비스 신청 내역|숲 맘 특권/);

  for (const route of ['/orders?done=order', '/sterilize/history', '/sterilize/new', '/perks']) {
    await open(route);
    await page.waitForURL('**/home');
    await see(profile.nickname + '님은');
  }
  for (const route of ['/checkout', '/subscribe']) {
    await open(route);
    await page.waitForURL('**/market');
    await see('마켓 준비 중이에요');
  }
  assert.deepEqual(problems, [], '브라우저 오류 또는 예상하지 않은 요청이 있습니다.');
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  await checkLaunch(browser);
  console.log('동네·중고 공개, 마이 메뉴, 마켓 준비 중 표시 및 직접 주소 이동 확인 완료');
} finally {
  await browser.close();
}

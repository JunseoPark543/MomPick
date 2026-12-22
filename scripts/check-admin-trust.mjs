// next build 결과와 가상 회원만 사용한다. 모든 외부 요청을 가로채며 실제 로그인, QR 발급, 제재는 하지 않는다.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as pause } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ||
  readFileSync('apps/admin/.env.local', 'utf8').match(/NEXT_PUBLIC_SUPABASE_URL\s*=\s*["']?([^"'\s]+)/)[1]);
const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start','apps/admin','-H','127.0.0.1','-p','3183'],
  { windowsHide:true, stdio:'inherit', env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'} });
const origin = 'http://127.0.0.1:3183';
const id = '10000000-0000-4000-8000-000000000001';
const guide = '20000000-0000-4000-8000-000000000001';
const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const now = Math.floor(Date.now()/1000);
let browser;

async function check(role) {
  let level = 'aal1';
  const errors = [];
  const guides = [];
  const calls = [];
  const user = {id, email: 'qa@example.invalid', app_metadata:{}, user_metadata:{}, role:'authenticated',
    factors:[{id:'test-factor',status:'verified',factor_type:'totp',friendly_name:'시험 기기'}]};
  function session() {
    const access_token = [encode({alg:'HS256',typ:'JWT'}),encode({sub:id,exp:now+3600,iat:now,aal:level,role:user.role}),encode('local-only')].join('.');
    return { user, access_token, token_type:'bearer',expires_in:3600,expires_at:now+3600,refresh_token:'local-only' };
  }
  const context = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' });
  await context.addCookies([{name:'sb-'+project.hostname.split('.')[0]+'-auth-token',value:'base64-'+encode(session()),url:origin}]);
  await context.routeWebSocket('**/*', () => errors.push('실시간 연결'));
  await context.route('**/*', async route => {
    const req=route.request();
    const url=new URL(req.url());
    if (url.origin===origin) return route.continue();
    const path=url.pathname;
    if (url.origin === project.origin) {
      calls.push(path);
      const json = value => route.fulfill({json:value});
      switch(path) {
        case '/auth/v1/user': return json(user);
        case '/auth/v1/factors/test-factor/challenge': return json({id:'test-challenge',expires_at:now+120});
        case '/auth/v1/factors/test-factor/verify':
          if (req.postDataJSON().code!=='123456') return route.fulfill({status:400,json:{message:'invalid code'}});
          level='aal2';
          return json(session());
        case '/rest/v1/admin_users': return json(role === 'admin' ? [{user_id:id}] : []);
        case '/rest/v1/rpc/is_admin': return json(role === 'admin' && level === 'aal2');
        case '/rest/v1/neighborhoods': return json([{sigungu:'중구'}]);
        case '/rest/v1/rpc/partner_dashboard':
          assert.equal(level,'aal2');
          return json({week:'2026-12-21',prior:4,returned:2,regions:[],guides});
        case '/rest/v1/rpc/manage_partner_guide': {
          const form = req.postDataJSON();
          if (form.p_id) guides[0].active=form.p_active;
          else guides.push({id:guide,name:form.p_name,district:form.p_district,active:true,notice:form.p_notice,offer:'',views:0,joins:0,uses:0});
          return json(guide);
        }
        case '/rest/v1/reports': return json([{id:guide,chat_room_id:guide,reason:'fraud',reporter:{nickname:'점검'},status:'pending',created_at:new Date().toISOString()}]);
        case '/rest/v1/rpc/active_trade_holds': return json([]);
        case '/rest/v1/rpc/trade_report_context':
          assert.match(req.headers().accept, /vnd\.pgrst\.object/);
          return json({nickname:'거래 상대',reporter_count:1,held_until:null,excerpts:[{text:'대화 점검',other:true}]});
      }
    }
    errors.push(path);
    return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const see = (text) => page.getByText(text,{exact:true}).first().waitFor();
  const click = (name) => page.getByRole('button',{name,exact:true}).first().click();
  try {
    await page.goto(origin+'/partners');
    await see(role==='admin' ? '관리자 2단계 로그인' : '관리자 권한이 없어요');
    assert.ok(!calls.includes('/rest/v1/rpc/partner_dashboard'));
    if (role==='admin') {
      await page.locator('#admin-code').fill('654321');
      await click('확인하고 시작하기');
      await see('코드가 맞지 않거나 만료됐어요. 새 코드를 확인해 주세요.');
      assert.ok(!calls.includes('/rest/v1/rpc/partner_dashboard'));
      await page.locator('#admin-code').fill('123456');
      await click('확인하고 시작하기');
      await see('50.0%');
      await page.locator('[name=district]').selectOption('중구');
      await page.locator('[name=name]').fill('시험 기관');
      await page.locator('[name=notice]').fill('시험 안내');
      await click('안내 등록하고 QR 만들기');
      await see('인쇄용 QR 저장');
      assert.ok((await page.locator('a[download]').getAttribute('href')).startsWith('data:image/svg+xml'));
      assert.ok(await page.locator('svg[aria-label="시험 기관 전용 QR"] path').count());
      assert.equal(await page.locator('a[href*="/welcome?partner="]').getAttribute('href'),'https://app.mompik.com/welcome?partner='+guide);
      page.once('dialog', d=>d.accept());
      await click('안내 중지');
      await see('중지');
      assert.equal(await page.locator('a[download]').count(),0);
      await page.goto(origin+'/reports');
      await click('거래 신고 검토');
      await see('신고 직전 대화 최대 20개');
      assert.equal(await page.getByRole('button',{name:'거래 일시 제한'}).isEnabled(),false);
    }
    assert.deepEqual(errors,[]);
  } catch(e) {
    console.error({calls:calls.slice(-12),errors,screen:(await page.locator('body').innerText()).slice(0,260)});
    throw e;
  } finally { await context.close(); }
}
try {
  for (let i=0;i<80;i++) {
    if (server.exitCode != null) throw Error('관리자 서버 시작 실패');
    if (await fetch(origin+'/login').then(r=>r.ok,()=>false)) break;
    await pause(300);
  }
  browser=await chromium.launch({channel:'chrome'});
  await check('member');
  await check('admin');
  console.log('관리자 권한 거절, 2단계 코드 실패·성공, QR 발급·중지, 신고 검토 통과');
} finally {
  await browser?.close();
  server.kill();
}

// 빌드 결과와 가상 회원으로 관리자 신고 화면을 확인한다. 외부 요청과 실제 제재는 하지 않는다.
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
const reportId = '20000000-0000-4000-8000-000000000001';
const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const now = Math.floor(Date.now()/1000);
let browser;

async function check(role) {
  const level = 'aal1';
  const errors = [];
  const calls = [];
  const user = {id, email: 'qa@example.invalid', app_metadata:{}, user_metadata:{}, role:'authenticated',
    factors:[] };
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
        case '/rest/v1/admin_users': return json(role === 'admin' ? [{user_id:id}] : []);
        case '/rest/v1/rpc/is_admin': return json(role === 'admin');
        case '/rest/v1/reports': return json([{id:reportId,chat_room_id:reportId,reason:'fraud',reporter:{nickname:'점검'},status:'pending',created_at:new Date().toISOString()}]);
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
  page.setDefaultTimeout(40000);
  page.on('pageerror',e=>errors.push(e.message));
  const see = (text) => page.getByText(text,{exact:true}).first().waitFor();
  const click = (name) => page.getByRole('button',{name,exact:true}).first().click();
  try {
    await page.goto(origin+'/reports', { waitUntil: 'domcontentloaded' });
    if (role !== 'admin') await see('관리자 권한이 없어요');
    if (role==='admin') {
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
  console.log('관리자 권한 거절과 신고 검토 통과');
} finally {
  await browser?.close();
  server.kill();
}

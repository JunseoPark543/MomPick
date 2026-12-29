// 로컬 시험 서버에 예시 키즈카페 3곳 만들기 (운영 DB 금지 — 주소가 127.0.0.1·localhost 가 아니면 멈춘다)
//
//   LOCAL_SUPABASE_URL=http://127.0.0.1:54400 LOCAL_SUPABASE_ANON_KEY=... \
//   LOCAL_ADMIN_EMAIL=... LOCAL_ADMIN_PASSWORD=... LOCAL_ADMIN_TOTP_SECRET=... \
//   node scripts/local-kids-cafe-examples.mjs
//
// 실제 흐름 그대로 만든다: 가상 업체 가입 → 신청서 작성·사진 → 제출 → (관리자) 입점 확정·안전 정보·합의
// → 업체 확인 → (관리자) 공개. 관리자는 2단계 로그인한 시험 관리자여야 한다. 상호·주소·번호는 모두 가상이며 '예시'를 붙인다.
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const { LOCAL_SUPABASE_URL: URL_, LOCAL_SUPABASE_ANON_KEY: KEY, LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD, LOCAL_ADMIN_TOTP_SECRET } = process.env;

if (!URL_ || !KEY || !LOCAL_ADMIN_EMAIL || !LOCAL_ADMIN_PASSWORD || !LOCAL_ADMIN_TOTP_SECRET) {
  console.error('LOCAL_SUPABASE_URL, LOCAL_SUPABASE_ANON_KEY, LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD, LOCAL_ADMIN_TOTP_SECRET 를 넣어 주세요.');
  process.exit(1);
}
if (!['127.0.0.1', 'localhost'].includes(new URL(URL_).hostname)) {
  console.error('예시 업체는 이 PC의 시험 서버에만 넣어요. 운영 주소에는 실행하지 않습니다.');
  process.exit(1);
}

// 예시 업체 비밀번호는 처음 한 번 만들어 이 컴퓨터에만 저장한다 (Git 제외)
const accountsFile = path.join(here, 'kids-cafe-examples.local.json');
if (!fs.existsSync(accountsFile)) {
  fs.writeFileSync(accountsFile, JSON.stringify({ password: crypto.randomBytes(12).toString('base64url') }, null, 2));
}
const { password: PASSWORD } = JSON.parse(fs.readFileSync(accountsFile, 'utf8'));

const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const must = (result, what) => {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
};
const seoulDate = (days) => new Date(Date.now() + 9 * 3600e3 + days * 86400e3).toISOString().slice(0, 10);

// 관리자 2단계 로그인용 6자리 코드 (RFC 6238)
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

// 파스텔 배경에 풍선 몇 개를 그린 예시 사진 (PNG)
function examplePhoto(seed, [r, g, b]) {
  const width = 960;
  const height = 720;
  const random = (n) => ((Math.sin(seed * 97 + n * 13) + 1) / 2);
  const balloons = Array.from({ length: 5 }, (_, i) => ({
    x: 120 + random(i) * 720,
    y: 160 + random(i + 9) * 260,
    radius: 50 + random(i + 3) * 40,
    color: [[237, 93, 102], [244, 183, 64], [120, 180, 230], [140, 200, 150], [255, 255, 255]][(i + seed) % 5],
  }));
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      const shade = 1 - (y / height) * 0.18;
      let pixel = y > height * 0.78 ? [230, 214, 196] : [r * shade, g * shade, b * shade];
      for (const ball of balloons) {
        const dx = x - ball.x;
        const dy = (y - ball.y) * 0.85;
        if (dx * dx + dy * dy < ball.radius * ball.radius) pixel = ball.color;
        else if (Math.abs(dx) < 2 && y > ball.y + ball.radius * 0.9 && y < ball.y + ball.radius * 2.4) pixel = [120, 110, 100];
      }
      row.set(pixel.map(Math.round), 1 + x * 3);
    }
    rows.push(row);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const week = (open, close, closedDays = []) =>
  Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, closedDays.includes(d) ? null : { open, close }]));

// 서로 다른 화면 상황을 보여 주는 세 곳: 혜택·예약 링크 있음 / 전화만·선택 항목 없음 / 혜택 기간 끝남·음식·단체
const EXAMPLES = [
  {
    email: 'example-cafe-1@example.com',
    name: '예시 몽글 키즈카페',
    branch: '역삼점',
    area: ['강남구', '역삼1동'],
    position: { latitude: 37.4999, longitude: 127.0364 },
    color: [253, 226, 228],
    fields: {
      summary: '돌 전 아기도 편하게 노는 영아 전용 공간 (예시)',
      description: '실제 업체가 아닌 예시예요. 화면 확인용으로 만든 가상의 정보입니다.\n낮은 미끄럼틀과 볼풀이 있는 영아 공간을 따로 두었어요.',
      address: '서울 강남구 예시로 12, 3층',
      phone: '02-000-0001',
      booking_url: 'https://example.com/booking',
      opening_hours: { ...week('10:00', '20:00', ['mon']), last_entry: '마감 1시간 전', closed_note: '매주 월요일' },
      prices: { child: 15000, guardian: 0, extra: '30분마다 3,000원', note: '' },
      base_minutes: 120,
      min_months: 0,
      max_months: 36,
      height_rule: '',
      guardian_rule: '아이 1명당 보호자 1명 이상 함께 입장',
      supplies: '아이·보호자 양말',
      has_infant_zone: true,
      has_nursing_room: true,
      has_diaper_table: true,
      has_stroller_storage: true,
      parking_type: 'free',
      parking_note: '건물 지하 2시간 무료',
      play_facilities: ['볼풀', '미끄럼틀', '촉감 놀이'],
      benefit: { content: '맘픽 화면을 보여 주면 보호자 음료 1잔 무료', starts_on: '', ends_on: seoulDate(90), how_to_use: '결제할 때 이 화면을 보여 주세요', exclusions: '주말·공휴일 제외' },
      refund_info: '입장 전 전액 환불, 입장 후 환불 불가',
      owner_name: '김예시',
      business_number: '000-00-00001',
    },
  },
  {
    email: 'example-cafe-2@example.com',
    name: '예시 아기숲 플레이룸',
    branch: '서교점',
    area: ['마포구', '서교동'],
    position: { latitude: 37.5551, longitude: 126.922 },
    color: [222, 236, 250],
    fields: {
      summary: '뛰어놀기 좋아하는 두 살 이후 아이에게 (예시)',
      description: '',
      address: '서울 마포구 예시길 34, 2층',
      phone: '02-000-0002',
      booking_url: '',
      opening_hours: { ...week('11:00', '19:00'), last_entry: '', closed_note: '' },
      prices: { child: 12000, guardian: 3000, extra: '', note: '' },
      base_minutes: 90,
      min_months: 24,
      max_months: 84,
      height_rule: '키 130cm 이하',
      guardian_rule: '7세 이하는 보호자 동반',
      supplies: '',
      has_infant_zone: false,
      has_nursing_room: false,
      has_diaper_table: false,
      has_stroller_storage: false,
      parking_type: 'paid',
      parking_note: '근처 공영 주차장 이용',
      play_facilities: [],
      benefit: null,
      refund_info: '방문 전날까지 전화로 취소',
      owner_name: '이예시',
      business_number: '000-00-00002',
    },
  },
  {
    email: 'example-cafe-3@example.com',
    name: '예시 토닥 키즈파크',
    branch: '잠실점',
    area: ['송파구', '잠실본동'],
    position: { latitude: 37.5066, longitude: 127.083 },
    color: [226, 244, 228],
    fields: {
      summary: '생일파티와 대관이 되는 넓은 키즈파크 (예시)',
      description: '실제 업체가 아닌 예시예요. 혜택 기간이 끝난 경우 화면에서 혜택이 숨겨지는지 보여 줘요.',
      address: '서울 송파구 예시대로 56, 1층',
      phone: '02-000-0003',
      booking_url: 'https://example.com/reserve',
      opening_hours: { ...week('10:00', '21:00'), last_entry: '20:00', closed_note: '설·추석 당일' },
      prices: { child: 18000, guardian: 5000, extra: '1시간마다 5,000원', note: '24개월 미만 50% 할인' },
      base_minutes: 120,
      min_months: 6,
      max_months: 96,
      height_rule: '',
      guardian_rule: '보호자 1명 이상 함께 입장',
      supplies: '양말',
      has_infant_zone: true,
      has_nursing_room: true,
      has_diaper_table: true,
      has_stroller_storage: false,
      parking_type: 'none',
      parking_note: '',
      play_facilities: ['트램펄린', '정글짐', '볼풀', '모래 놀이'],
      food_info: '어린이 돈가스·주먹밥 판매\n이유식은 가져와 먹일 수 있어요',
      party_info: '생일파티 룸 2시간 대관 (10명까지)',
      benefit: { content: '첫 방문 아이 요금 10% 할인', starts_on: seoulDate(-60), ends_on: seoulDate(-1), how_to_use: '입장할 때 맘픽 화면을 보여 주세요', exclusions: '' },
      refund_url: 'https://example.com/refund',
      owner_name: '박예시',
      business_number: '000-00-00003',
    },
  },
];

async function adminClient() {
  const sb = client();
  must(await sb.auth.signInWithPassword({ email: LOCAL_ADMIN_EMAIL, password: LOCAL_ADMIN_PASSWORD }), '관리자 로그인');
  const factors = must(await sb.auth.mfa.listFactors(), '관리자 2단계 목록');
  const factor = factors.totp.find((f) => f.status === 'verified');
  if (!factor) throw new Error('시험 관리자에 2단계 로그인을 먼저 등록해 주세요.');
  must(await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(LOCAL_ADMIN_TOTP_SECRET) }), '관리자 2단계 확인');
  return sb;
}

async function businessClient(email) {
  const sb = client();
  const signIn = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (!signIn.error) return { sb, isNew: false };
  must(await sb.auth.signUp({ email, password: PASSWORD, options: { data: { adult_confirmed: true, terms_agreed: true } } }), `${email} 가입`);
  return { sb, isNew: true };
}

const admin = await adminClient();

for (const [index, example] of EXAMPLES.entries()) {
  const { sb, isNew } = await businessClient(example.email);
  if (!isNew) {
    console.log(`건너뜀: ${example.name} ${example.branch} (이미 만든 계정)`);
    continue;
  }
  const [sigungu, dong] = example.area;
  const place = must(await sb.from('neighborhoods').select('code').eq('sigungu', sigungu).eq('dong', dong).single(), '동네 찾기');

  const cafeId = must(
    await sb.rpc('start_kids_cafe', {
      p_name: example.name,
      p_branch_name: example.branch,
      p_manager_name: '예시 담당자',
      p_manager_phone: `010-0000-000${index + 1}`,
      p_manager_email: example.email,
    }),
    '신청서 시작',
  );

  const photos = [];
  for (let i = 0; i < 4; i++) {
    const photoPath = `${cafeId}/${crypto.randomUUID()}.png`;
    must(
      await sb.storage.from('kids-cafe-photos').upload(photoPath, examplePhoto(index * 10 + i, example.color), { contentType: 'image/png' }),
      '사진 올리기',
    );
    photos.push(photoPath);
  }

  must(await sb.from('kids_cafes').update({ ...example.fields, neighborhood_code: place.code, photos }).eq('id', cafeId), '신청서 저장');
  must(
    await sb.rpc('save_kids_cafe_contact', {
      p_cafe: cafeId,
      p_manager_name: '예시 담당자',
      p_manager_phone: `010-0000-000${index + 1}`,
      p_manager_email: example.email,
      p_emergency_phone: `010-0000-100${index + 1}`,
    }),
    '연락처 저장',
  );
  must(await sb.rpc('submit_kids_cafe', { p_cafe: cafeId, p_agree_privacy: true, p_agree_photos: true, p_agree_truth: true }), '제출');

  // 관리자: 입점 확정 → 안전 정보·좌표·합의
  const cafe = must(await admin.from('kids_cafes').select('seller_id').eq('id', cafeId).single(), '신청서 읽기');
  must(await admin.from('sellers').update({ status: 'active' }).eq('id', cafe.seller_id), '입점 확정');
  must(
    await admin
      .from('kids_cafes')
      .update({
        inspection_status: example.fields.play_facilities.length ? 'verified' : 'not_applicable',
        inspection_expires_at: example.fields.play_facilities.length ? seoulDate(200) : null,
        insurance_status: 'verified',
        insurance_expires_at: index === 0 ? seoulDate(20) : seoulDate(300),
        verified_at: seoulDate(0),
        // 좌표는 운영팀만 넣는다
        ...example.position,
      })
      .eq('id', cafeId),
    '안전 정보',
  );
  must(
    await admin
      .from('kids_cafe_private')
      .update({ promotion_terms: '예시 합의: 광고비·수수료 없이 소개하고, 예약·결제는 업체에서 진행합니다.' })
      .eq('cafe_id', cafeId),
    '상호 홍보 합의',
  );

  // 업체: 완성 페이지 확인 → 관리자: 공개
  must(await sb.rpc('confirm_kids_cafe', { p_cafe: cafeId }), '업체 확인');
  must(await admin.from('kids_cafes').update({ status: 'published' }).eq('id', cafeId), '공개');
  console.log(`공개: ${example.name} ${example.branch}`);
}

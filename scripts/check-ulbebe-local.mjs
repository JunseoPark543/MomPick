import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const origin = process.env.LOCAL_SUPABASE_API;
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY;
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_KEY;
const target = new URL(origin);
assert.equal(target.protocol, 'http:');
assert.ok(['127.0.0.1', 'localhost'].includes(target.hostname));
assert.equal(target.port, '54321');
assert.ok(anonKey && serviceKey);

const testUsers = [];
const uploads = [];
let cleanupFailed = false;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=', 'base64');

async function request(path, { method = 'GET', token, service = false, json, body, headers = {} } = {}) {
  const key = service ? serviceKey : anonKey;
  const requestHeaders = { apikey: key, authorization: `Bearer ${token ?? key}`, ...headers };
  if (json !== undefined) requestHeaders['content-type'] = 'application/json';
  const response = await fetch(new URL(path, target), {
    method, headers: requestHeaders, body: json === undefined ? body : JSON.stringify(json),
    redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, ok: response.ok, data };
}

async function createUser() {
  const signup = await request('/auth/v1/signup', {
    method: 'POST', json: {
      email: `ulbebe-${randomUUID()}@example.com`,
      password: `${randomUUID()}aA1!`,
      data: { adult_confirmed: true, terms_agreed: true },
    },
  });
  assert.ok(signup.ok, `local signup failed (${signup.status})`);
  const user = { id: signup.data?.user?.id, token: signup.data?.access_token };
  assert.ok(user.id, 'local signup did not return a user');
  testUsers.push(user);
  assert.ok(user.token, 'local signup did not return a session');
  return user;
}

try {
  const anon = await request('/rest/v1/rpc/reserve_ulbebe_chat', { method: 'POST', json: {} });
  assert.ok(!anon.ok, 'anonymous caller accessed the quota function');

  const first = await createUser();
  const second = await createUser();
  const location = await request('/rest/v1/neighborhoods?select=code&limit=1');
  assert.ok(location.ok && location.data?.[0]?.code, 'no local neighborhood');
  for (const user of testUsers) {
    const profile = await request(`/rest/v1/profiles?id=eq.${user.id}&select=id`, {
      method: 'PATCH', token: user.token, json: { neighborhood_code: location.data[0].code },
      headers: { prefer: 'return=representation' },
    });
    assert.ok(profile.ok && profile.data?.length === 1, `could not prepare profile (${profile.status})`);
  }

  for (let i = 0; i < 31; i++) {
    const quota = await request('/rest/v1/rpc/reserve_ulbebe_chat', { method: 'POST', token: first.token, json: {} });
    assert.ok(quota.ok && quota.data === (i < 30), `quota check ${i + 1} failed (${quota.status})`);
  }
  const otherQuota = await request('/rest/v1/rpc/reserve_ulbebe_chat', { method: 'POST', token: second.token, json: {} });
  assert.ok(otherQuota.ok && otherQuota.data === true, 'members did not have separate quotas');

  const requestId = randomUUID();
  const postData = { board: 'local', category: 'question', title: 'Local test', body: 'This is fictional test content.', agent_request_id: requestId };
  const post = await request('/rest/v1/posts?select=id,author_id,neighborhood_code', { method: 'POST', token: first.token, json: postData, headers: { prefer: 'return=representation' } });
  assert.ok(post.ok && post.data?.[0]?.author_id === first.id && post.data[0].neighborhood_code === location.data[0].code, `post failed (${post.status})`);
  const duplicatePost = await request('/rest/v1/posts', { method: 'POST', token: first.token, json: postData });
  assert.equal(duplicatePost.data?.code, '23505', 'duplicate post was not blocked');
  const forgedPost = await request('/rest/v1/posts', { method: 'POST', token: first.token, json: { ...postData, agent_request_id: randomUUID(), author_id: second.id } });
  assert.ok(!forgedPost.ok, 'another author could be supplied');

  const photoPath = `${first.id}/${randomUUID()}.png`;
  const photo = await request(`/storage/v1/object/used-images/${photoPath}`, { method: 'POST', token: first.token, body: png, headers: { 'content-type': 'image/png', 'x-upsert': 'false' } });
  assert.ok(photo.ok, `photo upload failed (${photo.status})`);
  uploads.push({ path: photoPath, token: first.token });
  const foreignPhoto = await request(`/storage/v1/object/used-images/${first.id}/${randomUUID()}.png`, { method: 'POST', token: second.token, body: png, headers: { 'content-type': 'image/png', 'x-upsert': 'false' } });
  assert.ok(!foreignPhoto.ok, 'upload to another member folder was accepted');
  const foreignList = await request('/storage/v1/object/list/used-images', { method: 'POST', token: second.token, json: { prefix: first.id, limit: 100, offset: 0 } });
  assert.ok(!foreignList.ok || (Array.isArray(foreignList.data) && foreignList.data.length === 0), 'another member could list the photo');
  const foreignDelete = await request('/storage/v1/object/used-images', { method: 'DELETE', token: second.token, json: { prefixes: [photoPath] } });
  assert.ok(!foreignDelete.ok || (Array.isArray(foreignDelete.data) && foreignDelete.data.length === 0), 'another member could delete the photo');
  const ownList = await request('/storage/v1/object/list/used-images', { method: 'POST', token: first.token, json: { prefix: first.id, limit: 100, offset: 0 } });
  assert.ok(ownList.ok && ownList.data?.length === 1, 'owner cannot see their own photo');

  const itemData = { title: 'Local toy', description: 'Fictional item.', category: 'toy', price: 10000, condition: 'good', image_paths: [photoPath], safe_pay_available: false, agent_request_id: requestId };
  const item = await request('/rest/v1/used_items?select=id,seller_id,neighborhood_code', { method: 'POST', token: first.token, json: itemData, headers: { prefer: 'return=representation' } });
  assert.ok(item.ok && item.data?.[0]?.seller_id === first.id && item.data[0].neighborhood_code === location.data[0].code, `item failed (${item.status})`);
  const duplicateItem = await request('/rest/v1/used_items', { method: 'POST', token: first.token, json: itemData });
  assert.equal(duplicateItem.data?.code, '23505', 'duplicate item was not blocked');

} finally {
  for (const upload of uploads) {
    const removed = await request('/storage/v1/object/used-images', { method: 'DELETE', token: upload.token, json: { prefixes: [upload.path] } }).catch(() => null);
    if (!removed?.ok || !Array.isArray(removed.data) || removed.data.length !== 1) {
      cleanupFailed = true;
      const fallback = await request('/storage/v1/object/used-images', { method: 'DELETE', service: true, json: { prefixes: [upload.path] } }).catch(() => null);
      if (!fallback?.ok || !Array.isArray(fallback.data) || fallback.data.length !== 1) console.error('Could not clean up a local test upload.');
    }
  }
  for (const user of testUsers) {
    const removed = await request(`/auth/v1/admin/users/${user.id}`, { method: 'DELETE', service: true }).catch(() => null);
    if (!removed?.ok) {
      cleanupFailed = true;
      console.error('Could not remove a local test user.');
    }
  }
  if (cleanupFailed) throw new Error('A member could not delete their own local test photo.');
}
console.log('Local API checks passed: signup, quota, post, photo, item, permissions, duplicates and cleanup.');

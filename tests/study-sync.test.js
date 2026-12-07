import { resetStorage } from './helpers/chrome-mock.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = await import('../src/background/store.js');
const sync = await import('../src/background/sync.js');

const lesson = { videoId: 'vid1', title: 'Video', channel: 'Kênh', lang: 'en' };
const note = (over = {}) => ({ videoId: 'vid1', type: 'word', text: 'run', context: 'I run.', timeSec: 3, ...over });

/**
 * Supabase giả: Auth + PostgREST tối thiểu, có trigger "bản mới hơn thắng" và cột rev như SQL thật.
 */
function fakeSupabase() {
  let rev = 0;
  const tables = { notes: new Map(), lessons: new Map() };
  const calls = [];
  const keyOf = (table, row) => (table === 'notes' ? row.id : `u1|${row.video_id}`);

  function upsert(table, rows) {
    for (const row of rows) {
      const k = keyOf(table, row);
      const old = tables[table].get(k);
      if (old && row.updated_at <= old.updated_at) continue; // vl_lww
      tables[table].set(k, { ...old, ...row, rev: ++rev });
    }
  }

  async function fetchImpl(url, init = {}) {
    const u = new URL(url);
    calls.push(`${init.method ?? 'GET'} ${u.pathname}`);
    const reply = (status, body) => ({
      ok: status < 400,
      status,
      text: async () => (body == null ? '' : JSON.stringify(body)),
    });
    if (u.pathname === '/auth/v1/token') {
      const body = JSON.parse(init.body);
      if (u.searchParams.get('grant_type') === 'password' && body.password !== 'secret')
        return reply(400, { msg: 'Invalid login credentials' });
      return reply(200, {
        access_token: 'at',
        refresh_token: 'rt',
        expires_in: 3600,
        user: { id: 'u1', email: 'me@example.com' },
      });
    }
    if (init.headers?.authorization !== 'Bearer at') return reply(401, { message: 'JWT' });
    const table = u.pathname.split('/').pop();
    if ((init.method ?? 'GET') === 'POST') {
      upsert(table, JSON.parse(init.body));
      return reply(201, null);
    }
    const after = Number(u.searchParams.get('rev').replace('gt.', ''));
    const limit = Number(u.searchParams.get('limit'));
    const rows = [...tables[table].values()].filter((r) => r.rev > after).sort((a, b) => a.rev - b.rev);
    return reply(200, rows.slice(0, limit));
  }
  return { fetchImpl, tables, calls, upsert, nextRev: () => ++rev };
}

beforeEach(resetStorage);

test('Lưu với study = true đưa note vào danh sách học (nút "Thêm vào danh sách học")', async () => {
  const n = await store.saveNote(note({ study: true }), lesson);
  assert.equal(n.study, true);
  assert.equal(n.srs.status, 'new');
  assert.ok(n.studyAddedAt);
  // "Chỉ lưu" lại cùng note không làm mất trạng thái học
  const again = await store.saveNote(note({ study: false, meaningContext: 'chạy' }), lesson);
  assert.equal(again.study, true);
});

test('setStudy bật/tắt nhiều note; reviewNote chấm theo SM-2', async () => {
  const a = await store.saveNote(note({ text: 'a' }), lesson);
  const b = await store.saveNote(note({ text: 'b' }), lesson);
  const changed = await store.setStudy([a.id, b.id], true);
  assert.equal(changed.length, 2);
  const reviewed = await store.reviewNote(a.id, 'good');
  assert.equal(reviewed.srs.interval, 1);
  assert.equal(reviewed.status, 'learning');
  await store.setStudy(a.id, false);
  assert.equal((await store.getNote(a.id)).srs.interval, 1, 'giữ tiến độ khi bỏ khỏi danh sách học');
});

test('Ghi cục bộ đánh dấu dirty; xóa tạo tombstone', async () => {
  const n = await store.saveNote(note(), lesson);
  let p = await store.pendingChanges();
  assert.equal(p.notes.length, 1);
  assert.equal(p.lessons.length, 1);
  await store.deleteNote(n.id);
  p = await store.pendingChanges();
  assert.equal(p.notes.length, 0);
  assert.deepEqual(
    p.tombstones.map((t) => t.id),
    [n.id],
  );
});

test('applyRemote: bản mới hơn thắng, bản cũ bị bỏ qua, xóa từ xa xóa ở máy', async () => {
  const n = await store.saveNote(note(), lesson);
  assert.equal(
    await store.applyRemote({
      notes: [{ id: n.id, deleted: false, updatedAt: n.updatedAt - 1, data: { text: 'cũ' } }],
      lessons: [],
    }),
    0,
  );
  await store.applyRemote({
    notes: [{ id: n.id, deleted: false, updatedAt: n.updatedAt + 1, data: { ...n, text: 'mới' } }],
    lessons: [],
  });
  assert.equal((await store.getNote(n.id)).text, 'mới');
  await store.applyRemote({ notes: [{ id: n.id, deleted: true, updatedAt: n.updatedAt + 2, data: {} }], lessons: [] });
  await assert.rejects(store.getNote(n.id));
  // dữ liệu kéo về không bị đánh dấu để đẩy ngược lên
  const p = await store.pendingChanges();
  assert.ok(!p.notes.some((x) => x.id === n.id));
});

test('Đồng bộ đầu tiên: đăng nhập đẩy toàn bộ dữ liệu cũ lên', async () => {
  const fake = fakeSupabase();
  await store.saveNote(note({ study: true }), lesson);
  await store.saveNote(note({ text: 'walk' }), lesson);
  await sync.configure({ url: 'https://demo.supabase.co/', anonKey: 'anon' });
  const st = await sync.signIn({ email: 'me@example.com', password: 'secret' }, { fetchImpl: fake.fetchImpl });
  assert.equal(st.signedIn, true);
  assert.equal(st.email, 'me@example.com');
  assert.equal(st.pending, 0);
  assert.equal(fake.tables.notes.size, 2);
  assert.equal(fake.tables.lessons.size, 1);
  const row = [...fake.tables.notes.values()].find((r) => r.text === 'run');
  assert.equal(row.study, true);
  assert.equal(row.data.srs.status, 'new');
});

test('Sai mật khẩu báo lỗi SYNC_AUTH', async () => {
  const fake = fakeSupabase();
  await sync.configure({ url: 'https://demo.supabase.co', anonKey: 'anon' });
  await assert.rejects(sync.signIn({ email: 'me@example.com', password: 'wrong' }, { fetchImpl: fake.fetchImpl }), {
    code: 'SYNC_AUTH',
  });
});

test('Hai chiều: chấm thẻ trên web kéo về extension; xóa ở extension đẩy lên web', async () => {
  const fake = fakeSupabase();
  const n = await store.saveNote(note({ study: true }), lesson);
  await sync.configure({ url: 'https://demo.supabase.co', anonKey: 'anon' });
  await sync.signIn({ email: 'me@example.com', password: 'secret' }, { fetchImpl: fake.fetchImpl });

  // Website chấm "Nhớ" (ghi thẳng vào database với updated_at mới hơn)
  const remote = fake.tables.notes.get(n.id);
  const later = remote.updated_at + 1;
  fake.upsert('notes', [
    {
      ...remote,
      updated_at: later,
      data: { ...remote.data, srs: { ...remote.data.srs, status: 'learning', interval: 1 } },
    },
  ]);
  const r1 = await sync.syncNow({ fetchImpl: fake.fetchImpl });
  assert.equal(r1.pulled, 1);
  assert.equal((await store.getNote(n.id)).srs.interval, 1);
  assert.equal(r1.pushed, 0, 'không đẩy ngược dữ liệu vừa kéo về');

  // Extension xóa note (sau lần chấm trên web) -> lên database thành deleted = true
  await new Promise((r) => setTimeout(r, 5));
  await store.deleteNote(n.id);
  const r2 = await sync.syncNow({ fetchImpl: fake.fetchImpl });
  assert.equal(r2.pushed, 1);
  assert.equal(fake.tables.notes.get(n.id).deleted, true);
});

test('Bản cũ hơn từ máy khác không ghi đè bản mới trên database', async () => {
  const fake = fakeSupabase();
  const n = await store.saveNote(note(), lesson);
  await sync.configure({ url: 'https://demo.supabase.co', anonKey: 'anon' });
  await sync.signIn({ email: 'me@example.com', password: 'secret' }, { fetchImpl: fake.fetchImpl });
  const newer = { ...fake.tables.notes.get(n.id) };
  fake.upsert('notes', [{ ...newer, updated_at: newer.updated_at + 5000, text: 'mới trên web' }]);
  // Máy này sửa nhưng đồng hồ máy chậm hơn -> updatedAt nhỏ hơn bản trên web
  await store.updateNote(n.id, { userNote: 'sửa ở máy' });
  await sync.syncNow({ fetchImpl: fake.fetchImpl });
  assert.equal(fake.tables.notes.get(n.id).text, 'mới trên web');
});

test('Chưa cấu hình thì syncNow báo SYNC_NOT_CONFIGURED', async () => {
  await assert.rejects(sync.syncNow(), { code: 'SYNC_NOT_CONFIGURED' });
});

import { resetStorage } from './helpers/chrome-mock.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = await import('../src/background/store.js');
const { costUsd } = await import('../src/background/usage.js');

const lesson = { videoId: 'vid1', title: 'Test video', channel: 'Kênh', lang: 'en' };
const note = (over = {}) => ({
  videoId: 'vid1',
  type: 'word',
  text: 'run',
  context: 'I run daily.',
  timeSec: 12,
  source: 'ai',
  ...over,
});

beforeEach(resetStorage);

test('saveNote tạo note và lesson (FR-13, TC-05)', async () => {
  const saved = await store.saveNote(note(), lesson);
  assert.ok(saved.id);
  assert.equal(saved.status, 'new');
  assert.equal((await store.listNotes()).length, 1);
  assert.equal((await store.listLessons())[0].title, 'Test video');
});

test('note trùng nội dung trong cùng video thì cập nhật, không tạo mới (FR-13)', async () => {
  const a = await store.saveNote(note({ meaningContext: 'chạy' }), lesson);
  const b = await store.saveNote(note({ text: ' Run', meaningContext: 'chạy bộ' }), lesson);
  assert.equal(a.id, b.id);
  assert.equal((await store.listNotes()).length, 1);
  assert.equal((await store.getNote(a.id)).meaningContext, 'chạy bộ');
});

test('lưu song song không mất note', async () => {
  await Promise.all(['a', 'b', 'c', 'd'].map((t) => store.saveNote(note({ text: t }), lesson)));
  assert.equal((await store.listNotes()).length, 4);
});

test('updateNote / deleteNote (FR-17)', async () => {
  const n = await store.saveNote(note(), lesson);
  await store.updateNote(n.id, { userNote: 'hay', id: 'hack' });
  assert.equal((await store.getNote(n.id)).userNote, 'hay');
  await store.deleteNote(n.id);
  await assert.rejects(store.getNote(n.id));
});

test('xuất rồi nhập lại khôi phục đủ dữ liệu và không chứa API key (FR-19, TC-06)', async () => {
  await store.updateSettings({ apiKey: 'sk-ant-secret' });
  await store.saveNote(note(), lesson);
  await store.saveNote(note({ text: 'walk' }), lesson);
  const backup = await store.exportAll();
  assert.ok(!JSON.stringify(backup).includes('sk-ant-secret'));

  resetStorage();
  const res = await store.importAll(JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(res, { lessons: 1, notes: 2 });
  assert.equal((await store.notesByVideo('vid1')).length, 2);
});

test('importAll từ chối file lạ', async () => {
  await assert.rejects(store.importAll({ foo: 1 }));
});

test('toPublicSettings che API key (NFR-04)', () => {
  const pub = store.toPublicSettings({ apiKey: 'sk-ant-api03-abcdefgh1234', model: 'x' });
  assert.equal(pub.apiKey, undefined);
  assert.equal(pub.hasApiKey, true);
  assert.equal(pub.apiKeyMasked, 'sk-...1234');
});

test('costUsd tính theo giá model (FR-22)', () => {
  const usd = costUsd('claude-haiku-5-5', { input_tokens: 1_000_000, output_tokens: 1_000_000 });
  assert.ok(Math.abs(usd - 0.6) < 1e-9);
});

test('5.000 note vẫn lưu và đọc được (NFR-08)', async () => {
  const notes = {};
  for (let i = 0; i < 5000; i++) notes[`n${i}`] = { ...note({ text: `w${i}` }), id: `n${i}`, updatedAt: i };
  await globalThis.chrome.storage.local.set({ notes });
  const t0 = performance.now();
  await store.saveNote(note({ text: 'new' }), lesson);
  assert.equal((await store.listNotes()).length, 5001);
  assert.ok(performance.now() - t0 < 1000);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lruGet, lruPut } from '../src/shared/lru.js';
import { cacheKey, normalizeText } from '../src/shared/hash.js';

test('lruPut xóa mục dùng lâu nhất khi vượt giới hạn (SRS – Cache 2.000 mục)', () => {
  let map = {};
  map = lruPut(map, 'a', 1, 2, 1);
  map = lruPut(map, 'b', 2, 2, 2);
  map = lruGet(map, 'a', 3).map; // dùng lại a -> b thành cũ nhất
  map = lruPut(map, 'c', 3, 2, 4);
  assert.deepEqual(Object.keys(map).sort(), ['a', 'c']);
});

test('lruGet trả undefined khi không có', () => {
  assert.equal(lruGet({}, 'x').value, undefined);
});

test('cacheKey giống nhau khi chỉ khác hoa/thường và khoảng trắng (FR-12)', async () => {
  const a = await cacheKey({ lang: 'en', type: 'word', text: 'Run ', context: 'I  run daily.' });
  const b = await cacheKey({ lang: 'en', type: 'word', text: 'run', context: 'i run daily.' });
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('cacheKey khác nhau khi ngữ cảnh khác', async () => {
  const a = await cacheKey({ lang: 'en', type: 'phrase', text: "I'm down", context: 'Wanna go out? I’m down.' });
  const b = await cacheKey({ lang: 'en', type: 'phrase', text: "I'm down", context: 'I failed. I’m down.' });
  assert.notEqual(a, b);
});

test('normalizeText', () => {
  assert.equal(normalizeText('  Hello   World '), 'hello world');
  assert.equal(normalizeText(null), '');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJson3, mergeIntoSentences, findCueIndex, contextAround, formatTime } from '../src/shared/cues.js';

test('parseJson3 đọc events và bỏ dòng rỗng (FR-02)', () => {
  const cues = parseJson3({
    events: [
      { tStartMs: 0, dDurationMs: 1500, segs: [{ utf8: 'hey ' }, { utf8: 'guys' }] },
      { tStartMs: 1500, dDurationMs: 500, segs: [{ utf8: '\n' }] },
      { tStartMs: 2000 }, // không có segs
      { tStartMs: 2500, dDurationMs: 1000, segs: [{ utf8: 'welcome back.' }] },
    ],
  });
  assert.deepEqual(cues, [
    { start: 0, end: 1.5, text: 'hey guys' },
    { start: 2.5, end: 3.5, text: 'welcome back.' },
  ]);
});

test('mergeIntoSentences ghép phụ đề tự động theo dấu câu (FR-02)', () => {
  const merged = mergeIntoSentences([
    { start: 0, end: 1, text: "so I'm" },
    { start: 1, end: 2, text: 'down for that.' },
    { start: 2, end: 3, text: 'what about you?' },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].text, "so I'm down for that.");
  assert.equal(merged[0].start, 0);
  assert.equal(merged[0].end, 2);
});

test('mergeIntoSentences ngắt khi có khoảng lặng dài', () => {
  const merged = mergeIntoSentences([
    { start: 0, end: 1, text: 'hello' },
    { start: 5, end: 6, text: 'world' },
  ]);
  assert.equal(merged.length, 2);
});

test('findCueIndex tìm đúng cue đang phát (FR-04)', () => {
  const cues = [
    { start: 0, end: 2, text: 'a' },
    { start: 2, end: 4, text: 'b' },
    { start: 4, end: 6, text: 'c' },
  ];
  assert.equal(findCueIndex(cues, -1), -1);
  assert.equal(findCueIndex(cues, 0), 0);
  assert.equal(findCueIndex(cues, 3.9), 1);
  assert.equal(findCueIndex(cues, 100), 2);
  assert.equal(findCueIndex([], 1), -1);
});

test('contextAround lấy cue trước, hiện tại và sau (FR-07)', () => {
  const cues = ['A.', 'B.', 'C.', 'D.'].map((text, i) => ({ start: i, end: i + 1, text }));
  assert.equal(contextAround(cues, 0), 'A. B.');
  assert.equal(contextAround(cues, 2), 'B. C. D.');
});

test('formatTime', () => {
  assert.equal(formatTime(75.4), '1:15');
  assert.equal(formatTime(3725), '1:02:05');
});

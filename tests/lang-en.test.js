import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLanguagePack } from '../src/lang/index.js';
import { pickTrack } from '../src/content/youtube/transcript/caption-track.js';
import { parseTimestamp } from '../src/content/youtube/transcript/transcript-panel.js';

const en = getLanguagePack('en');

test('tokenize giữ từ có dấu nháy và vị trí (FR-06)', () => {
  const tokens = en.tokenize("I'm down, aren't you?");
  assert.deepEqual(
    tokens.map((t) => t.word),
    ["I'm", 'down', "aren't", 'you'],
  );
  assert.equal("I'm down, aren't you?".slice(tokens[2].start, tokens[2].end), "aren't");
});

test('countWords dùng để giới hạn cụm 2–8 từ', () => {
  assert.equal(en.countWords('give up on'), 3);
  assert.equal(en.countWords('  '), 0);
});

test('buildUserMessage có nội dung chọn và câu ngữ cảnh', () => {
  const msg = en.buildUserMessage({ type: 'phrase', text: "I'm down", context: 'Wanna grab pizza? I’m down.' });
  assert.match(msg, /một cụm/);
  assert.match(msg, /I'm down/);
  assert.match(msg, /grab pizza/);
});

test('schema: mọi trường đều required và khớp mô hình Note (FR-09)', () => {
  assert.deepEqual([...en.schema.required].sort(), Object.keys(en.schema.properties).sort());
  assert.equal(en.schema.additionalProperties, false);
});

test('getLanguagePack trả tiếng Anh khi mã không tồn tại', () => {
  assert.equal(getLanguagePack('xx').id, 'en');
});

test('pickTrack ưu tiên phụ đề người làm, sau đó phụ đề tự động (FR-01)', () => {
  const asr = { baseUrl: 'a', lang: 'en', kind: 'asr' };
  const manual = { baseUrl: 'm', lang: 'en-US', kind: '' };
  const vi = { baseUrl: 'v', lang: 'vi', kind: '' };
  assert.equal(pickTrack([asr, manual, vi]), manual);
  assert.equal(pickTrack([asr, vi]), asr);
  assert.equal(pickTrack([vi]), null);
});

test('parseTimestamp đọc mốc thời gian bảng Transcript (FR-03)', () => {
  assert.equal(parseTimestamp('0:07'), 7);
  assert.equal(parseTimestamp('12:30'), 750);
  assert.equal(parseTimestamp('1:02:05'), 3725);
});

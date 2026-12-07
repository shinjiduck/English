import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSession,
  createReviewCard,
  dueCards,
  formatInterval,
  previewIntervals,
  reviewCard,
  reviewPatch,
  studyPatch,
} from '../src/shared/sm2.js';

const DAY = 86_400_000;

test('SM-2 tạo card mới đến hạn ngay', () => {
  const card = createReviewCard('n1', 1000);
  assert.equal(card.dueAt, 1000);
  assert.equal(card.status, 'new');
});

test('Again đưa card về learning trong 10 phút và tính 1 lần quên', () => {
  const next = reviewCard(
    { ...createReviewCard('n1', 0), easeFactor: 2.5, repetitions: 2, interval: 6 },
    'again',
    1000,
  );
  assert.equal(next.status, 'learning');
  assert.equal(next.dueAt, 601000);
  assert.equal(next.repetitions, 0);
  assert.equal(next.lapses, 1);
  assert.equal(next.easeFactor, 2.3);
});

test('Good và Easy tăng interval', () => {
  const card = createReviewCard('n1', 0);
  assert.equal(reviewCard(card, 'good', 0).interval, 1);
  assert.equal(reviewCard(card, 'easy', 0).interval, 4);
});

test('Chuỗi Good: 1 -> 6 -> 15 ngày, rồi thành "known" khi >= 21 ngày', () => {
  let c = createReviewCard('n1', 0);
  const intervals = [];
  for (let i = 0; i < 4; i++) {
    c = reviewCard(c, 'good', i * DAY);
    intervals.push(c.interval);
  }
  assert.deepEqual(intervals, [1, 6, 15, 38]);
  assert.equal(c.status, 'known');
  assert.equal(c.firstReviewedAt, 0);
});

test('Độ dễ không xuống dưới 1.3', () => {
  let c = createReviewCard('n1', 0);
  for (let i = 0; i < 20; i++) c = reviewCard(c, 'again', i);
  assert.equal(c.easeFactor, 1.3);
});

test('dueCards lọc, sắp xếp và giới hạn', () => {
  const cards = [
    { noteId: 'late', dueAt: 20 },
    { noteId: 'due', dueAt: 10 },
    { noteId: 'future', dueAt: 100 },
  ];
  assert.deepEqual(
    dueCards(cards, 20, 1).map((c) => c.noteId),
    ['due'],
  );
});

test('formatInterval và previewIntervals', () => {
  assert.equal(formatInterval(10 * 60_000), '10 phút');
  assert.equal(formatInterval(DAY), '1 ngày');
  assert.equal(formatInterval(90 * DAY), '3 tháng');
  assert.deepEqual(previewIntervals(createReviewCard('n', 0), 0), {
    again: '10 phút',
    hard: '1 ngày',
    good: '1 ngày',
    easy: '4 ngày',
  });
});

test('buildSession: thẻ đến hạn trước, rồi thẻ mới theo giới hạn mỗi ngày', () => {
  const now = new Date(2026, 11, 7, 20).getTime();
  const reviewed = (id, dueAt) => ({ id, study: true, srs: { ...createReviewCard(id, 0), status: 'learning', dueAt } });
  const notes = [
    { id: 'off', study: false },
    { id: 'deleted', study: true, deleted: true },
    reviewed('due2', now - 10),
    reviewed('due1', now - 100),
    reviewed('future', now + DAY),
    { id: 'new1', study: true, studyAddedAt: 1 },
    { id: 'new2', study: true, studyAddedAt: 2 },
    { id: 'new3', study: true, studyAddedAt: 3 },
  ];
  const { queue, counts } = buildSession(notes, { now, newPerDay: 2 });
  assert.deepEqual(
    queue.map((n) => n.id),
    ['due1', 'due2', 'new1', 'new2'],
  );
  assert.equal(counts.due, 2);
  assert.equal(counts.inStudy, 6);
});

test('buildSession trừ số thẻ mới đã học hôm nay', () => {
  const now = new Date(2026, 11, 7, 20).getTime();
  const learnedToday = {
    id: 'a',
    study: true,
    srs: { ...createReviewCard('a', 0), status: 'learning', firstReviewedAt: now - 1000, dueAt: now + DAY },
  };
  const notes = [learnedToday, { id: 'b', study: true }, { id: 'c', study: true }];
  const { queue, counts } = buildSession(notes, { now, newPerDay: 2 });
  assert.deepEqual(
    queue.map((n) => n.id),
    ['b'],
  );
  assert.equal(counts.newToday, 1);
});

test('studyPatch giữ tiến độ khi tắt rồi bật lại; reviewPatch cập nhật status note', () => {
  const note = { id: 'n', srs: { ...createReviewCard('n', 0), repetitions: 3, status: 'learning' } };
  assert.deepEqual(studyPatch(note, false), { study: false });
  assert.equal(studyPatch(note, true, 5).srs.repetitions, 3);
  const fresh = studyPatch({ id: 'x' }, true, 5);
  assert.equal(fresh.srs.status, 'new');
  assert.equal(fresh.studyAddedAt, 5);
  const p = reviewPatch({ id: 'x', ...fresh }, 'good', 10);
  assert.equal(p.status, 'learning');
  assert.equal(p.srs.interval, 1);
});

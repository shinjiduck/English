// Chế độ học chuẩn của VocaLearn: lịch ôn SM-2 + cách dựng phiên học mỗi ngày (BR-10, FR-26).
// Dùng chung cho trang Học của extension và website, nên ôn ở đâu cũng cùng một luật.
// Mô tả cho người dùng: docs/STUDY_MODE.md. Hàm thuần, test bằng Node.

export const RATINGS = Object.freeze(['again', 'hard', 'good', 'easy']);

export const RATING_LABEL = Object.freeze({ again: 'Quên', hard: 'Khó', good: 'Nhớ', easy: 'Dễ' });

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Khoảng ôn lại sau khi bấm "Quên". */
export const RELEARN_DELAY_MS = 10 * MINUTE;
/** Từ khoảng này trở lên coi là "đã thuộc" (status = known). */
export const KNOWN_INTERVAL_DAYS = 21;
/** Mặc định mỗi ngày. */
export const DEFAULT_NEW_PER_DAY = 20;
export const DEFAULT_MAX_REVIEWS_PER_DAY = 200;

/**
 * Trạng thái ôn tập của một thẻ, lưu trong `note.srs`.
 * @typedef {{
 *   noteId?: string, repetitions: number, interval: number, easeFactor: number,
 *   dueAt: number, lastReviewedAt: number|null, firstReviewedAt?: number|null,
 *   lapses?: number, status: 'new'|'learning'|'known'
 * }} ReviewCard
 */

/** @returns {ReviewCard} */
export function createReviewCard(noteId, now = Date.now()) {
  return {
    noteId,
    repetitions: 0,
    interval: 0,
    easeFactor: 2.5,
    dueAt: now,
    lastReviewedAt: null,
    firstReviewedAt: null,
    lapses: 0,
    status: 'new',
  };
}

/**
 * Chấm một thẻ và tính lần ôn tiếp theo.
 * - Quên: về học lại sau 10 phút, giảm độ dễ.
 * - Khó / Nhớ / Dễ: lần 1 sau 1 / 1 / 4 ngày, lần 2 sau 6 / 6 / 10 ngày, sau đó nhân với độ dễ.
 * @param {ReviewCard} card
 * @param {'again'|'hard'|'good'|'easy'} rating
 * @returns {ReviewCard}
 */
export function reviewCard(card, rating, now = Date.now()) {
  if (!RATINGS.includes(rating)) throw new RangeError(`Unknown rating: ${rating}`);
  const next = {
    ...card,
    lastReviewedAt: now,
    firstReviewedAt: card.firstReviewedAt ?? now,
    lapses: card.lapses ?? 0,
  };
  if (rating === 'again') {
    next.repetitions = 0;
    next.interval = 0;
    next.easeFactor = Math.max(1.3, card.easeFactor - 0.2);
    next.dueAt = now + RELEARN_DELAY_MS;
    next.status = 'learning';
    if (card.repetitions > 0) next.lapses += 1;
    return next;
  }
  const quality = { hard: 3, good: 4, easy: 5 }[rating];
  const easeDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  next.easeFactor = Math.max(1.3, card.easeFactor + easeDelta);
  next.repetitions = card.repetitions + 1;
  if (next.repetitions === 1) next.interval = rating === 'easy' ? 4 : 1;
  else if (next.repetitions === 2) next.interval = rating === 'easy' ? 10 : 6;
  else {
    const factor = rating === 'hard' ? 0.8 : rating === 'easy' ? 1.3 : 1;
    next.interval = Math.max(1, Math.round(card.interval * next.easeFactor * factor));
  }
  next.dueAt = now + next.interval * DAY;
  next.status = next.interval >= KNOWN_INTERVAL_DAYS ? 'known' : 'learning';
  return next;
}

/** Thẻ đến hạn, sắp theo hạn sớm nhất. */
export function dueCards(cards, now = Date.now(), limit = 20) {
  return cards
    .filter((c) => (c.dueAt ?? 0) <= now)
    .sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
    .slice(0, limit);
}

/** Nhãn khoảng ôn hiển thị dưới nút: "10 phút", "1 ngày", "3 tháng". */
export function formatInterval(ms) {
  const min = Math.round(ms / MINUTE);
  if (min < 60) return `${Math.max(1, min)} phút`;
  if (min < 24 * 60) return `${Math.round(min / 60)} giờ`;
  const days = Math.round(ms / DAY);
  if (days < 30) return `${days} ngày`;
  if (days < 365) return `${Math.round(days / 30)} tháng`;
  return `${(days / 365).toFixed(1)} năm`;
}

/** Xem trước khoảng ôn của 4 nút cho một thẻ. */
export function previewIntervals(card, now = Date.now()) {
  return Object.fromEntries(RATINGS.map((r) => [r, formatInterval(reviewCard(card, r, now).dueAt - now)]));
}

/** 0 giờ hôm nay theo giờ máy. */
export function startOfDay(now = Date.now()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Thẻ của một note trong danh sách học (tạo mới nếu note chưa có). */
export function cardOf(note, now = Date.now()) {
  return note.srs ?? createReviewCard(note.id, note.createdAt ?? now);
}

/**
 * Dựng phiên học hôm nay theo chế độ chuẩn:
 * 1) thẻ đến hạn (đã học trước đó) – hạn sớm nhất trước, tối đa `maxReviews`;
 * 2) thẻ mới – note thêm vào danh sách học sớm nhất trước, tối đa `newPerDay` trừ số đã học hôm nay.
 * Chỉ lấy note có `study = true` và chưa bị xóa.
 * @returns {{ queue: object[], counts: { due: number, newToday: number, newLeft: number, inStudy: number, known: number } }}
 */
export function buildSession(
  notes,
  { now = Date.now(), newPerDay = DEFAULT_NEW_PER_DAY, maxReviews = DEFAULT_MAX_REVIEWS_PER_DAY } = {},
) {
  const study = notes.filter((n) => n.study && !n.deleted);
  const today = startOfDay(now);
  const isNew = (n) => !n.srs || n.srs.status === 'new';
  const reviews = study
    .filter((n) => !isNew(n) && n.srs.dueAt <= now)
    .sort((a, b) => a.srs.dueAt - b.srs.dueAt)
    .slice(0, maxReviews);
  const newToday = study.filter((n) => (n.srs?.firstReviewedAt ?? 0) >= today).length;
  const newLeft = Math.max(0, newPerDay - newToday);
  const fresh = study
    .filter(isNew)
    .sort((a, b) => (a.studyAddedAt ?? a.createdAt ?? 0) - (b.studyAddedAt ?? b.createdAt ?? 0))
    .slice(0, newLeft);
  return {
    queue: [...reviews, ...fresh],
    counts: {
      due: reviews.length,
      newToday,
      newLeft: fresh.length,
      inStudy: study.length,
      known: study.filter((n) => n.srs?.status === 'known').length,
    },
  };
}

/** Patch cho note khi bật/tắt "đang học". Giữ nguyên tiến độ cũ nếu tắt rồi bật lại. */
export function studyPatch(note, study, now = Date.now()) {
  if (!study) return { study: false };
  return {
    study: true,
    studyAddedAt: note.studyAddedAt ?? now,
    srs: note.srs ?? createReviewCard(note.id, now),
  };
}

/** Patch cho note sau khi chấm thẻ. `status` của note theo SRS – Mô hình dữ liệu (new/learning/known). */
export function reviewPatch(note, rating, now = Date.now()) {
  const srs = reviewCard(cardOf(note, now), rating, now);
  return { srs, status: srs.status };
}

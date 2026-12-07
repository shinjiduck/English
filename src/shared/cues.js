// Xử lý cue phụ đề (FR-02, FR-04). Hàm thuần, test bằng Node.

/** @typedef {{ start: number, end: number, text: string }} Cue  thời gian tính bằng giây */

/**
 * Đọc định dạng `json3` của YouTube timedtext.
 * @param {{ events?: Array<{ tStartMs?: number, dDurationMs?: number, segs?: Array<{ utf8?: string }> }> }} json
 * @returns {Cue[]}
 */
export function parseJson3(json) {
  const cues = [];
  for (const ev of json?.events ?? []) {
    if (!ev.segs) continue;
    const text = ev.segs
      .map((s) => s.utf8 ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const start = (ev.tStartMs ?? 0) / 1000;
    cues.push({ start, end: start + (ev.dDurationMs ?? 0) / 1000, text });
  }
  return cues;
}

const SENTENCE_END = /[.!?…]["')\]]?$/;

/**
 * Ghép phụ đề tự động bị chia vụn thành câu (FR-02): ngắt khi gặp dấu kết câu,
 * khoảng lặng dài hoặc câu quá dài.
 * @param {Cue[]} cues
 * @param {{ maxGapSec?: number, maxChars?: number }} [opts]
 * @returns {Cue[]}
 */
export function mergeIntoSentences(cues, { maxGapSec = 1.2, maxChars = 160 } = {}) {
  const out = [];
  let cur = null;
  for (const c of cues) {
    if (cur && (c.start - cur.end > maxGapSec || cur.text.length + c.text.length > maxChars)) {
      out.push(cur);
      cur = null;
    }
    cur = cur ? { start: cur.start, end: Math.max(cur.end, c.end), text: `${cur.text} ${c.text}` } : { ...c };
    if (SENTENCE_END.test(cur.text)) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Tìm cue đang phát tại thời điểm `t` (tìm nhị phân, đủ nhanh cho NFR-03).
 * Trả -1 nếu `t` nằm trước cue đầu tiên.
 * @param {Cue[]} cues sắp theo start tăng dần
 */
export function findCueIndex(cues, t) {
  let lo = 0;
  let hi = cues.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** 75.4 -> "1:15", 3725 -> "1:02:05" */
export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/** Câu ngữ cảnh = cue trước + cue chứa + cue sau (FR-07). */
export function contextAround(cues, index) {
  return [cues[index - 1], cues[index], cues[index + 1]]
    .filter(Boolean)
    .map((c) => c.text)
    .join(' ');
}

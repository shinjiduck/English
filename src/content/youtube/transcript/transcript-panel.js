// Lớp 2 (FR-03): mở bảng "Transcript" của YouTube và đọc từng dòng.
// Phụ thuộc cấu trúc HTML của YouTube: khi lớp này hỏng, sửa các SELECTOR bên dưới.

import { sleep, waitFor } from '../../dom.js';
import { mergeIntoSentences } from '../../../shared/cues.js';

const SELECTOR = {
  openButton: 'ytd-video-description-transcript-section-renderer button',
  segment: 'ytd-transcript-segment-renderer',
  time: '.segment-timestamp',
  text: '.segment-text',
};

export function parseTimestamp(s) {
  return String(s)
    .trim()
    .split(':')
    .map(Number)
    .reduce((acc, n) => acc * 60 + n, 0);
}

/** @returns {Promise<import('../../../shared/cues.js').Cue[] | null>} */
export async function fromTranscriptPanel() {
  if (!document.querySelector(SELECTOR.segment)) {
    // Nút mở nằm trong phần mô tả video; có thể cần mở rộng mô tả trước.
    document.querySelector('#description-inline-expander #expand')?.click();
    await sleep(300);
    const btn = document.querySelector(SELECTOR.openButton);
    if (!btn) return null;
    btn.click();
    try {
      await waitFor(SELECTOR.segment, { timeoutMs: 5000 });
    } catch {
      return null;
    }
  }
  const rows = [...document.querySelectorAll(SELECTOR.segment)];
  const raw = rows
    .map((r) => ({
      start: parseTimestamp(r.querySelector(SELECTOR.time)?.textContent ?? '0'),
      text: (r.querySelector(SELECTOR.text)?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    }))
    .filter((c) => c.text);
  if (!raw.length) return null;
  const cues = raw.map((c, i) => ({ ...c, end: raw[i + 1]?.start ?? c.start + 5 }));
  // TODO(FR-03): đóng bảng Transcript sau khi đọc nếu nó do extension mở.
  return mergeIntoSentences(cues);
}

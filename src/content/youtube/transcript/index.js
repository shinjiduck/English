// Lấy lời thoại với 3 lớp dự phòng (FR-01 – FR-03, UC-01 luồng thay thế 2a):
// file phụ đề -> bảng Transcript -> phụ đề CC trên màn hình.

import { fromCaptionTrack } from './caption-track.js';
import { fromTranscriptPanel } from './transcript-panel.js';
import { watchCcOverlay } from './cc-overlay.js';

/**
 * @typedef {{ kind: 'static', source: 'caption-track'|'transcript-panel', cues: import('../../../shared/cues.js').Cue[] }
 *         | { kind: 'live', source: 'cc-overlay', watch: typeof watchCcOverlay }
 *         | { kind: 'none' }} TranscriptResult
 */

/** @returns {Promise<TranscriptResult>} */
export async function loadTranscript(info, lang = 'en') {
  const layers = [
    ['caption-track', () => fromCaptionTrack(info, lang)],
    ['transcript-panel', () => fromTranscriptPanel()],
  ];
  for (const [source, load] of layers) {
    try {
      const cues = await load();
      if (cues?.length) return { kind: 'static', source, cues };
    } catch (err) {
      console.debug('[VocaLearn] lớp', source, 'lỗi:', err);
    }
  }
  if (info?.tracks?.length) return { kind: 'live', source: 'cc-overlay', watch: watchCcOverlay };
  return { kind: 'none' }; // FR-05: không có phụ đề
}

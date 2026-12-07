// Lớp 3 (FR-03): đọc phụ đề CC đang hiện trên video và cộng dồn theo thời gian.
// Chỉ có lời thoại của đoạn đã phát, nên khung lời thoại sẽ dài dần khi xem.

import { player } from '../player.js';

const CAPTION_SELECTOR = '.ytp-caption-segment';

/**
 * @param {(cue: import('../../../shared/cues.js').Cue) => void} onCue
 * @returns {() => void} hàm dừng theo dõi
 */
export function watchCcOverlay(onCue) {
  // Bật CC nếu đang tắt.
  const ccButton = document.querySelector('.ytp-subtitles-button');
  if (ccButton?.getAttribute('aria-pressed') === 'false') ccButton.click();

  let last = '';
  let lastStart = 0;
  let pendingTimer = 0;
  const flush = () => {
    pendingTimer = 0;
    if (!last) return;
    const now = player.currentTime;
    onCue({ start: lastStart, end: now, text: last });
    last = '';
  };
  const container = document.querySelector('#movie_player') ?? document.body;
  const obs = new MutationObserver(() => {
    const text = [...container.querySelectorAll(CAPTION_SELECTOR)]
      .map((el) => el.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text || text === last) return;
    const now = player.currentTime;
    if (!last || !text.startsWith(last)) {
      if (last) flush();
      lastStart = now;
    }
    last = text;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(flush, 900);
  });
  obs.observe(container, { childList: true, subtree: true, characterData: true });
  return () => {
    clearTimeout(pendingTimer);
    flush();
    obs.disconnect();
  };
}

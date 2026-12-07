// Bọc thẻ <video> của YouTube: dừng, chạy, tua, đọc thời điểm (FR-04, FR-05, FR-07).

function video() {
  return /** @type {HTMLVideoElement|null} */ (
    document.querySelector('video.html5-main-video') ?? document.querySelector('video')
  );
}

export const player = {
  get currentTime() {
    return video()?.currentTime ?? 0;
  },
  get paused() {
    return video()?.paused ?? true;
  },
  pause() {
    video()?.pause();
  },
  play() {
    video()
      ?.play()
      .catch(() => {});
  },
  seek(sec) {
    const v = video();
    if (v) v.currentTime = Math.max(0, sec);
  },
};

/** Lấy thông tin player từ page-bridge.js (MAIN world). */
export function getPlayerInfo(timeoutMs = 3000) {
  return new Promise((resolve) => {
    const onReply = (e) => {
      clearTimeout(timer);
      document.removeEventListener('vocalearn:player', onReply);
      try {
        resolve(JSON.parse(e.detail));
      } catch {
        resolve(null);
      }
    };
    const timer = setTimeout(() => {
      document.removeEventListener('vocalearn:player', onReply);
      resolve(null);
    }, timeoutMs);
    document.addEventListener('vocalearn:player', onReply);
    document.dispatchEvent(new CustomEvent('vocalearn:get-player'));
  });
}

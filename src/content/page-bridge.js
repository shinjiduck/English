// Chạy trong "MAIN world" của trang YouTube (không phải isolated world) để đọc dữ liệu player,
// vì content script thường không thấy biến JS của trang. Chỉ ĐỌC, không gọi API, không có key.
// Giao tiếp với content script bằng CustomEvent mang chuỗi JSON (FR-01).
(() => {
  document.addEventListener('vocalearn:get-player', () => {
    let pr;
    try {
      pr = document.getElementById('movie_player')?.getPlayerResponse?.() ?? null;
    } catch {
      pr = null;
    }
    const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    const detail = JSON.stringify({
      videoId: pr?.videoDetails?.videoId ?? null,
      title: pr?.videoDetails?.title ?? '',
      channel: pr?.videoDetails?.author ?? '',
      tracks: tracks.map((t) => ({
        baseUrl: t.baseUrl,
        lang: t.languageCode,
        kind: t.kind ?? '', // 'asr' = phụ đề tự động
        name: t.name?.simpleText ?? t.name?.runs?.[0]?.text ?? '',
      })),
    });
    document.dispatchEvent(new CustomEvent('vocalearn:player', { detail }));
  });
})();

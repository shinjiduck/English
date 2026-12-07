// Trang Học flashcard của extension (FR-26). Luật học và giao diện dùng chung với website:
// src/shared/sm2.js + src/shared/flashcard-ui.js.
import { MSG, send } from '../../shared/messages.js';
import { SEEK_BACK_SEC } from '../../shared/constants.js';
import { mountStudy } from '../../shared/flashcard-ui.js';
import { getLanguagePack } from '../../lang/index.js';

const container = document.getElementById('study');

async function start() {
  const [notesRes, settingsRes, syncRes] = await Promise.all([
    send(MSG.NOTES_LIST),
    send(MSG.SETTINGS_GET),
    send(MSG.SYNC_STATUS),
  ]);
  if (!notesRes.ok) {
    container.textContent = notesRes.error.message;
    return;
  }
  const s = settingsRes.ok ? settingsRes.data : {};
  if (syncRes.ok && syncRes.data.signedIn) document.getElementById('sync').textContent = '☁ Đang đồng bộ';

  mountStudy(container, {
    notes: notesRes.data,
    newPerDay: s.newPerDay,
    voice: { voiceName: s.voiceName, rate: s.rate, bcp47: getLanguagePack(s.lang).bcp47 },
    videoUrl: (n) =>
      n.videoId
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(n.videoId)}&t=${Math.max(0, Math.floor((n.timeSec ?? 0) - SEEK_BACK_SEC))}s`
        : null,
    onRate: async (note, rating) => {
      const res = await send(MSG.NOTE_REVIEW, { id: note.id, rating });
      if (!res.ok) throw new Error(res.error.message);
      return res.data;
    },
    onExit: () => (location.href = '../notebook/index.html'),
  });
}

start();

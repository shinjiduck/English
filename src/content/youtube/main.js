// Điều phối chế độ Xem & Note trên YouTube (UC-01, UC-02, UC-03).
// YouTube là ứng dụng một trang: chuyển video không tải lại trang, nên nghe sự kiện `yt-navigate-finish`.

import { MSG, send } from '../../shared/messages.js';
import { HIGHLIGHT_INTERVAL_MS } from '../../shared/constants.js';
import { contextAround, findCueIndex } from '../../shared/cues.js';
import { getLanguagePack } from '../../lang/index.js';
import { waitFor } from '../dom.js';
import { player, getPlayerInfo } from './player.js';
import { loadTranscript } from './transcript/index.js';
import { createPanel } from './panel.js';
import { createExplainCard } from './explain-card.js';

let session = null;
let navId = 0;

export function start() {
  document.addEventListener('yt-navigate-finish', route);
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== MSG.TRANSCRIPT_TOGGLE) return;
    if (msg.payload?.enabled) route();
    else {
      session?.destroy();
      session = null;
    }
  });
  route();
}

async function route() {
  const myNav = ++navId; // chuyển video liên tục thì chỉ giữ lần cuối
  session?.destroy();
  session = null;
  const url = new URL(location.href);
  if (url.pathname !== '/watch' || !url.searchParams.get('v')) return;

  const res = await send(MSG.SETTINGS_GET);
  if (!res.ok || !res.data.transcriptEnabled || myNav !== navId) return; // FR-23
  const created = await createSession(url.searchParams.get('v'), res.data).catch((err) => {
    console.warn('[VocaLearn]', err);
    return null;
  });
  if (myNav !== navId) created?.destroy();
  else session = created;
}

async function createSession(videoId, settings) {
  const pack = getLanguagePack(settings.lang);
  const secondary = await waitFor('#secondary-inner, #secondary');
  const cleanups = [];

  const panel = createPanel({
    mountBefore: secondary,
    pack,
    onSeek: (sec) => player.seek(sec),
    onPick: (pick) => openCard(pick),
  });
  const syncTheme = () => panel.root.host.toggleAttribute('dark', document.documentElement.hasAttribute('dark'));
  syncTheme();

  const card = createExplainCard({
    container: panel.panelEl,
    getVoice: () => ({ voiceName: settings.voiceName, rate: settings.rate, bcp47: pack.bcp47 }),
  });

  // ---------- UC-01: lấy lời thoại ----------
  panel.setStatus('Đang lấy lời thoại…');
  const t0 = performance.now();
  const info = await getPlayerInfo();
  const lesson = {
    videoId,
    title: info?.title || document.title.replace(/ - YouTube$/, ''),
    channel: info?.channel ?? '',
    lang: pack.id,
  };
  const transcript = await loadTranscript(info, pack.id);

  if (transcript.kind === 'static') {
    panel.setCues(transcript.cues);
    panel.setStatus('');
    console.debug(`[VocaLearn] lời thoại (${transcript.source}) sau ${Math.round(performance.now() - t0)} ms`); // NFR-01
  } else if (transcript.kind === 'live') {
    panel.setStatus('Đang đọc phụ đề CC trên video – lời thoại sẽ hiện dần khi xem.');
    cleanups.push(transcript.watch((cue) => panel.appendCue(cue)));
  } else {
    panel.setStatus('Video này không có phụ đề.'); // FR-05
  }

  // Tô sáng theo video, tối thiểu 4 lần/giây (FR-04); việc làm mỗi lần rất nhẹ (NFR-03).
  const timer = setInterval(() => {
    const cues = panel.getCues();
    if (cues.length) panel.setActive(findCueIndex(cues, player.currentTime));
  }, HIGHLIGHT_INTERVAL_MS);
  cleanups.push(() => clearInterval(timer));

  await refreshSaved();

  // ---------- UC-02: note và xem giải thích ----------
  async function openCard(pick) {
    const wasPlaying = !player.paused;
    player.pause(); // FR-07
    const cues = panel.getCues();
    const req = {
      lang: pack.id,
      type: pick.type,
      text: pick.text,
      context: pick.type === 'sentence' ? cues[pick.cueIndex].text : contextAround(cues, pick.cueIndex),
    };
    const timeSec = cues[pick.cueIndex]?.start ?? player.currentTime;

    card.setHandlers({
      onClose: () => wasPlaying && player.play(),
      onSave: (cur, opts) => saveNote(cur, timeSec, opts?.study ?? true),
    });
    card.showLoading(req, pick.anchor); // FR-08

    const started = performance.now();
    const res = await send(MSG.EXPLAIN, req);
    if (!res.ok) return card.showError(req, res.error);
    card.showResult(req, res.data);
    console.debug(
      `[VocaLearn] thẻ giải thích ${Math.round(performance.now() - started)} ms`,
      res.data.cached ? '(cache)' : '',
    ); // NFR-02
  }

  // ---------- UC-03: lưu ----------
  // `study = true`: lưu và đưa vào danh sách học flashcard (FR-26)
  async function saveNote(cur, timeSec, study) {
    if (!cur?.result) return;
    const note = {
      videoId,
      type: cur.req.type,
      text: cur.req.text,
      context: cur.req.context,
      timeSec,
      source: cur.source,
      ...cur.result,
      study,
    };
    const res = await send(MSG.NOTE_SAVE, { note, lesson });
    if (res.ok) {
      card.markSaved({ study });
      await refreshSaved();
    } else card.showError(cur.req, res.error);
  }

  async function refreshSaved() {
    const res = await send(MSG.NOTES_BY_VIDEO, { videoId });
    if (res.ok) panel.setSaved(res.data.filter((n) => n.videoId === videoId));
  }

  return {
    destroy() {
      cleanups.forEach((fn) => fn());
      card.destroy();
      panel.destroy();
    },
  };
}

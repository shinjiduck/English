// Trang Sổ từ (F-07; FR-15 – FR-18). Đọc qua message, ghi qua message: service worker là nơi duy nhất ghi dữ liệu.
import { MSG, send } from '../../shared/messages.js';
import { SEEK_BACK_SEC } from '../../shared/constants.js';
import { formatTime } from '../../shared/cues.js';
import { AVAILABLE_LANGS } from '../../lang/index.js';
import { buildSession, formatInterval } from '../../shared/sm2.js';

const $ = (id) => document.getElementById(id);
const TYPE_LABEL = { word: 'Từ', phrase: 'Cụm', sentence: 'Câu' };

/** Tạo phần tử; text luôn qua textContent để không chèn HTML từ dữ liệu. */
function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.flat().filter((c) => c != null && c !== false));
  return e;
}

let lessons = [];
let notes = [];
let openVideoId = new URLSearchParams(location.search).get('v');
let loading = true;
let loadError = '';

async function load() {
  loading = true;
  loadError = '';
  render();
  const [l, n] = await Promise.all([send(MSG.LESSONS_LIST), send(MSG.NOTES_LIST)]);
  if (!l.ok || !n.ok) {
    loading = false;
    loadError = l.error?.message || n.error?.message || 'Không tải được Sổ từ.';
    render();
    return;
  }
  lessons = l.data;
  notes = n.data;
  loading = false;
  renderStudyLink();
  render();
}

function renderStudyLink() {
  const { queue } = buildSession(notes);
  $('studyLink').textContent = queue.length ? `Học flashcard (${queue.length})` : 'Học flashcard';
}

/** Thêm/bỏ note khỏi danh sách học (FR-26). */
async function setStudy(ids, study) {
  const res = await send(MSG.NOTE_SET_STUDY, { ids, study });
  if (!res.ok) return alert(res.error.message);
  const byId = new Map(res.data.map((n) => [n.id, n]));
  notes = notes.map((n) => byId.get(n.id) ?? n);
  renderStudyLink();
  render();
}

function studyLabel(n) {
  if (!n.study) return '';
  const s = n.srs;
  if (!s || s.status === 'new') return 'Đang học · thẻ mới';
  if (s.status === 'known') return 'Đã thuộc';
  const left = s.dueAt - Date.now();
  return left <= 0 ? 'Đang học · đến hạn ôn' : `Đang học · ôn sau ${formatInterval(left)}`;
}

/** FR-18: mở video tại đúng giây, lùi 2 giây để nghe cả đoạn trước. */
const videoUrl = (videoId, sec) =>
  `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${Math.max(0, Math.floor(sec - SEEK_BACK_SEC))}s`;

function matches(n) {
  const q = $('q').value.trim().toLowerCase();
  const type = $('type').value;
  const lang = $('lang').value;
  const studyFilter = $('studyFilter').value;
  const lessonLang = lessons.find((l) => l.videoId === n.videoId)?.lang;
  return (
    (!type || n.type === type) &&
    (!studyFilter ||
      (studyFilter === 'in' && n.study) ||
      (studyFilter === 'out' && !n.study) ||
      (studyFilter === 'known' && n.srs?.status === 'known')) &&
    (!lang || lessonLang === lang) &&
    (!q || [n.text, n.lemma, n.meaningContext, n.meaningCommon, n.userNote].some((s) => s?.toLowerCase().includes(q)))
  );
}

function render() {
  if (loading) {
    $('view').replaceChildren(el('p', { className: 'muted', textContent: 'Đang tải Sổ từ…' }));
    return;
  }
  if (loadError) {
    $('view').replaceChildren(el('p', { className: 'error', textContent: loadError }));
    return;
  }
  const filtering = $('q').value || $('type').value || $('lang').value || $('studyFilter').value;
  if (filtering) return renderNotes(notes.filter(matches), 'Kết quả tìm kiếm');
  if (openVideoId) {
    const lesson = lessons.find((l) => l.videoId === openVideoId);
    return renderNotes(
      notes.filter((n) => n.videoId === openVideoId).sort((a, b) => a.timeSec - b.timeSec),
      lesson?.title ?? openVideoId,
      true,
    );
  }
  renderLessons();
}

// FR-15: lesson theo ngày xem mới nhất, có ảnh thu nhỏ, số note, ngày xem (PRD – Sổ từ)
function renderLessons() {
  if (!lessons.length) {
    $('view').replaceChildren(
      el('p', { className: 'muted', textContent: 'Chưa có note nào. Mở một video YouTube và bấm vào từ để bắt đầu.' }),
    );
    return;
  }
  $('view').replaceChildren(
    el(
      'div',
      { className: 'lessons' },
      lessons.map((l) =>
        el(
          'button',
          { className: 'lesson', onclick: () => ((openVideoId = l.videoId), render()) },
          el('img', {
            src: `https://i.ytimg.com/vi/${encodeURIComponent(l.videoId)}/mqdefault.jpg`,
            alt: '',
            loading: 'lazy',
          }),
          el(
            'div',
            {},
            el('strong', { textContent: l.title }),
            el('span', {
              className: 'muted',
              textContent: `${notes.filter((n) => n.videoId === l.videoId).length} note · ${new Date(l.lastWatchedAt).toLocaleDateString('vi-VN')}`,
            }),
          ),
        ),
      ),
    ),
  );
}

function renderNotes(list, title, showBack = false) {
  const notInStudy = list.filter((n) => !n.study).map((n) => n.id);
  $('view').replaceChildren(
    el(
      'div',
      { className: 'row top' },
      el('h2', { textContent: `${title} (${list.length})` }),
      el(
        'div',
        { className: 'row' },
        notInStudy.length > 0 &&
          el('button', {
            className: 'primary',
            textContent: `＋ Thêm ${notInStudy.length} note vào danh sách học`,
            onclick: () => setStudy(notInStudy, true),
          }),
        showBack && el('button', { textContent: '← Tất cả bài', onclick: () => ((openVideoId = null), render()) }),
      ),
    ),
    ...list.map(renderNote),
  );
}

function renderNote(n) {
  const card = el(
    'article',
    { className: 'note' },
    el(
      'div',
      { className: 'note-head' },
      el('span', { className: `tag tag-${n.type}`, textContent: TYPE_LABEL[n.type] }),
      n.source === 'free' && el('span', { className: 'tag tag-free', textContent: 'Từ điển' }),
      el('strong', { textContent: n.text }),
      n.ipa && el('span', { className: 'muted', textContent: n.ipa }),
      n.pronVi && el('span', { textContent: n.pronVi }),
      el('a', {
        className: 'time',
        href: videoUrl(n.videoId, n.timeSec),
        target: '_blank',
        textContent: formatTime(n.timeSec),
      }),
      n.study && el('span', { className: `study-badge ${n.srs?.status ?? 'new'}`, textContent: studyLabel(n) }),
    ),
    el('p', { textContent: n.meaningContext || n.meaningCommon || '' }),
    el('p', { className: 'ctx', textContent: `“${n.context}”` }),
    n.userNote && el('p', { textContent: `Ghi chú: ${n.userNote}` }),
  );

  const actions = el(
    'div',
    { className: 'row actions' },
    n.study
      ? el('button', { textContent: 'Bỏ khỏi danh sách học', onclick: () => setStudy(n.id, false) })
      : el('button', {
          className: 'primary',
          textContent: '＋ Thêm vào danh sách học',
          onclick: () => setStudy(n.id, true),
        }),
    el('button', { textContent: 'Sửa', onclick: () => edit(n, card) }),
    n.source === 'free' &&
      el('button', { textContent: 'Giải thích lại bằng AI', onclick: (e) => reexplain(n, e.target) }),
    el('button', { className: 'danger', textContent: 'Xóa', onclick: () => remove(n) }),
  );
  card.append(actions);
  return card;
}

// FR-17: sửa nghĩa và ghi chú
function edit(n, card) {
  const meaning = el('textarea', { value: n.meaningContext || n.meaningCommon || '' });
  const userNote = el('textarea', { value: n.userNote ?? '' });
  card.replaceChildren(
    el('strong', { textContent: n.text }),
    el('label', { textContent: 'Nghĩa' }),
    meaning,
    el('label', { textContent: 'Ghi chú của tôi' }),
    userNote,
    el(
      'div',
      { className: 'row actions' },
      el('button', {
        className: 'primary',
        textContent: 'Lưu',
        onclick: async () => {
          const res = await send(MSG.NOTE_UPDATE, {
            id: n.id,
            patch: { meaningContext: meaning.value, userNote: userNote.value },
          });
          if (res.ok) await load();
          else alert(res.error.message);
        },
      }),
      el('button', { textContent: 'Hủy', onclick: render }),
    ),
  );
}

async function remove(n) {
  if (!confirm(`Xóa note "${n.text}"?`)) return;
  const res = await send(MSG.NOTE_DELETE, { id: n.id });
  if (res.ok) await load();
  else alert(res.error.message);
}

async function reexplain(n, btn) {
  btn.disabled = true;
  btn.textContent = 'Đang giải thích…';
  const res = await send(MSG.NOTE_REEXPLAIN, { id: n.id });
  if (res.ok) await load();
  else {
    alert(res.error.message);
    btn.disabled = false;
    btn.textContent = 'Giải thích lại bằng AI';
  }
}

$('lang').append(...AVAILABLE_LANGS.map((l) => new Option(l.name, l.id)));
['q', 'type', 'lang', 'studyFilter'].forEach((id) => $(id).addEventListener('input', render));
load();

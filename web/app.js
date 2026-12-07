// Website VocaLearn: đăng nhập, tổng quan, học flashcard, Sổ từ, sao lưu.
// Đọc/ghi thẳng Supabase (bảng notes, lessons – xem supabase/migrations). Extension đồng bộ vào cùng các bảng này.
// Luật học và giao diện flashcard dùng chung với extension: ../src/shared/sm2.js, flashcard-ui.js.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { mountStudy } from '../src/shared/flashcard-ui.js';
import { buildSession, formatInterval, reviewPatch, studyPatch } from '../src/shared/sm2.js';

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const app = document.getElementById('app');
const TYPE_LABEL = { word: 'Từ', phrase: 'Cụm', sentence: 'Câu' };
const SEEK_BACK_SEC = 2;

let session = null;
let notes = []; // note (data) chưa xóa
let lessons = [];
let unmountStudy = null;
let routed = false;

// ---------- Tiện ích DOM (không dùng innerHTML với dữ liệu) ----------
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...children.flat().filter((c) => c != null && c !== false));
  return e;
}
const show = (...nodes) => app.replaceChildren(...nodes);
const videoUrl = (n) =>
  n.videoId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(n.videoId)}&t=${Math.max(0, Math.floor((n.timeSec ?? 0) - SEEK_BACK_SEC))}s`
    : null;
const newPerDay = () => Number(localStorage.getItem('vl:newPerDay') ?? 20);

// ---------- Dữ liệu ----------
async function fetchAll(table, columns, filter = (q) => q) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(sb.from(table).select(columns)).range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function loadData() {
  const [noteRows, lessonRows] = await Promise.all([
    fetchAll('notes', 'id,data,updated_at', (q) => q.eq('deleted', false)),
    fetchAll('lessons', 'video_id,data,updated_at'),
  ]);
  notes = noteRows.map((r) => ({ ...r.data, id: r.id, updatedAt: Number(r.updated_at) }));
  lessons = lessonRows
    .map((r) => ({ ...r.data, videoId: r.video_id, updatedAt: Number(r.updated_at) }))
    .sort((a, b) => (b.lastWatchedAt ?? 0) - (a.lastWatchedAt ?? 0));
}

const noteRow = (n) => ({
  id: n.id,
  video_id: n.videoId ?? null,
  type: n.type ?? null,
  text: n.text ?? null,
  study: Boolean(n.study),
  due_at: n.srs?.dueAt ?? null,
  deleted: false,
  data: n,
  updated_at: n.updatedAt,
});

/** Ghi một hoặc nhiều note (đã có updatedAt mới). Database tự bỏ qua bản cũ hơn. */
async function saveNotes(list) {
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await sb.from('notes').upsert(list.slice(i, i + 500).map(noteRow), { onConflict: 'id' });
    if (error) throw error;
  }
  const byId = new Map(list.map((n) => [n.id, n]));
  notes = notes.map((n) => byId.get(n.id) ?? n);
  for (const n of list) if (!notes.some((x) => x.id === n.id)) notes.push(n);
}

async function patchNotes(ids, makePatch) {
  const now = Date.now();
  const updated = notes.filter((n) => ids.includes(n.id)).map((n) => ({ ...n, ...makePatch(n, now), updatedAt: now }));
  await saveNotes(updated);
  return updated;
}

// ---------- Đăng nhập ----------
function renderAuth(message = '') {
  const email = el('input', { type: 'email', autocomplete: 'username', required: true });
  const password = el('input', { type: 'password', autocomplete: 'current-password', minLength: 6, required: true });
  const status = el('p', { class: message ? 'ok' : 'muted' }, message);
  const run = async (fn, okText) => {
    status.className = 'muted';
    status.textContent = 'Đang xử lý…';
    const { data, error } = await fn();
    if (error) {
      status.className = 'err';
      status.textContent = error.message;
    } else if (okText && !data.session) {
      status.className = 'ok';
      status.textContent = okText;
    }
  };
  show(
    el(
      'div',
      { class: 'card auth' },
      el('h1', {}, 'Đăng nhập VocaLearn'),
      el('p', { class: 'muted' }, 'Dùng cùng tài khoản với phần Đồng bộ trong Cài đặt của extension.'),
      el('label', {}, 'Email'),
      email,
      el('label', {}, 'Mật khẩu'),
      password,
      el(
        'div',
        { class: 'row', style: 'margin-top:14px' },
        el(
          'button',
          {
            class: 'primary',
            onclick: () => run(() => sb.auth.signInWithPassword({ email: email.value, password: password.value })),
          },
          'Đăng nhập',
        ),
        el(
          'button',
          {
            onclick: () =>
              run(
                () =>
                  sb.auth.signUp({
                    email: email.value,
                    password: password.value,
                    options: { emailRedirectTo: location.origin + location.pathname },
                  }),
                'Đã tạo tài khoản. Mở email để xác nhận rồi đăng nhập.',
              ),
          },
          'Tạo tài khoản',
        ),
      ),
      status,
    ),
  );
}

// ---------- Tổng quan ----------
function renderHome() {
  const { queue, counts } = buildSession(notes, { newPerDay: newPerDay() });
  const stat = (label, value) =>
    el('div', { class: 'stat' }, el('b', {}, String(value)), el('span', { class: 'muted' }, label));
  show(
    el('h1', {}, 'Tổng quan'),
    el(
      'div',
      { class: 'stats' },
      stat('thẻ cần ôn hôm nay', counts.due),
      stat('thẻ mới hôm nay', counts.newLeft),
      stat('từ trong danh sách học', counts.inStudy),
      stat('từ đã thuộc', counts.known),
      stat('note trong Sổ từ', notes.length),
    ),
    el(
      'div',
      { class: 'card row between' },
      el(
        'span',
        {},
        queue.length ? `Có ${queue.length} thẻ đang chờ bạn.` : 'Hôm nay đã học xong. Quay lại vào ngày mai nhé!',
      ),
      queue.length > 0 && el('button', { class: 'primary', onclick: () => (location.hash = '#/study') }, 'Học ngay'),
    ),
    el(
      'div',
      { class: 'card' },
      el('h2', {}, 'Video gần đây'),
      lessons.length
        ? el(
            'ul',
            {},
            lessons
              .slice(0, 10)
              .map((l) =>
                el(
                  'li',
                  {},
                  el('a', { href: `#/notes?v=${encodeURIComponent(l.videoId)}` }, l.title || l.videoId),
                  el('span', { class: 'muted' }, ` · ${notes.filter((n) => n.videoId === l.videoId).length} note`),
                ),
              ),
          )
        : el(
            'p',
            { class: 'muted' },
            'Chưa có dữ liệu. Note từ trên YouTube bằng extension rồi bật đồng bộ trong Cài đặt.',
          ),
    ),
  );
}

// ---------- Học flashcard ----------
function renderStudy() {
  const box = el('div');
  const perDay = el('input', { type: 'number', min: 0, max: 200, value: newPerDay(), style: 'width:90px' });
  perDay.addEventListener('change', () => {
    localStorage.setItem('vl:newPerDay', String(Math.max(0, Math.min(200, Number(perDay.value) || 0))));
    renderStudy();
  });
  show(
    el(
      'div',
      { class: 'row between' },
      el('h1', {}, 'Học flashcard'),
      el('label', { class: 'row' }, 'Thẻ mới/ngày', perDay),
    ),
    box,
    el('p', { class: 'muted', style: 'text-align:center' }, 'Phím tắt: Space lật thẻ · 1 Quên · 2 Khó · 3 Nhớ · 4 Dễ'),
  );
  unmountStudy = mountStudy(box, {
    notes,
    newPerDay: newPerDay(),
    videoUrl,
    onRate: async (note, rating) => {
      const [updated] = await patchNotes([note.id], (n, now) => reviewPatch(n, rating, now));
      return updated;
    },
    onExit: () => (location.hash = '#/'),
  });
}

// ---------- Sổ từ ----------
function renderNotes(params) {
  const q = el('input', { type: 'search', placeholder: 'Tìm theo từ hoặc nghĩa…', value: params.get('q') ?? '' });
  const studyFilter = el(
    'select',
    {},
    [
      ['', 'Tất cả note'],
      ['in', 'Đang học'],
      ['out', 'Chưa học'],
      ['known', 'Đã thuộc'],
    ].map(([v, t]) => new Option(t, v)),
  );
  const list = el('div');
  const videoId = params.get('v');

  const draw = () => {
    const text = q.value.trim().toLowerCase();
    const f = studyFilter.value;
    const items = notes
      .filter((n) => !videoId || n.videoId === videoId)
      .filter(
        (n) =>
          !f || (f === 'in' && n.study) || (f === 'out' && !n.study) || (f === 'known' && n.srs?.status === 'known'),
      )
      .filter(
        (n) =>
          !text ||
          [n.text, n.lemma, n.meaningContext, n.meaningCommon, n.userNote].some((s) => s?.toLowerCase().includes(text)),
      )
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    const notIn = items.filter((n) => !n.study).map((n) => n.id);
    list.replaceChildren(
      el(
        'div',
        { class: 'row between', style: 'margin-bottom:12px' },
        el('span', { class: 'muted' }, `${items.length} note`),
        notIn.length > 0 &&
          el(
            'button',
            { class: 'primary', onclick: () => act(() => patchNotes(notIn, (n, now) => studyPatch(n, true, now))) },
            `＋ Thêm ${notIn.length} note vào danh sách học`,
          ),
      ),
      ...items.slice(0, 300).map(noteCard),
      items.length > 300 && el('p', { class: 'muted' }, 'Chỉ hiện 300 note đầu – dùng ô tìm kiếm để lọc.'),
    );
  };

  const act = async (fn) => {
    try {
      await fn();
      draw();
    } catch (err) {
      alert(err.message);
    }
  };

  const noteCard = (n) =>
    el(
      'article',
      { class: 'note' },
      el(
        'div',
        { class: 'note-head' },
        el('span', { class: `tag tag-${n.type}` }, TYPE_LABEL[n.type] ?? n.type),
        el('strong', {}, n.text),
        n.ipa && el('span', { class: 'muted' }, n.ipa),
        n.pronVi && el('span', {}, n.pronVi),
        videoUrl(n) && el('a', { href: videoUrl(n), target: '_blank', rel: 'noopener' }, '▶ video'),
        n.study && el('span', { class: 'badge' }, studyLabel(n)),
      ),
      el('p', {}, n.meaningContext || n.meaningCommon || ''),
      n.context && el('p', { class: 'ctx' }, `“${n.context}”`),
      el(
        'div',
        { class: 'row' },
        n.study
          ? el(
              'button',
              { onclick: () => act(() => patchNotes([n.id], (x, now) => studyPatch(x, false, now))) },
              'Bỏ khỏi danh sách học',
            )
          : el(
              'button',
              { class: 'primary', onclick: () => act(() => patchNotes([n.id], (x, now) => studyPatch(x, true, now))) },
              '＋ Thêm vào danh sách học',
            ),
        el(
          'button',
          { class: 'danger', onclick: () => confirm(`Xóa "${n.text}"?`) && act(() => deleteNote(n)) },
          'Xóa',
        ),
      ),
    );

  q.addEventListener('input', draw);
  studyFilter.addEventListener('input', draw);
  const lesson = lessons.find((l) => l.videoId === videoId);
  show(
    el(
      'div',
      { class: 'row between' },
      el('h1', {}, lesson ? lesson.title : 'Sổ từ'),
      videoId && el('a', { href: '#/notes' }, '← Tất cả note'),
    ),
    el('div', { class: 'row filters' }, q, studyFilter),
    list,
  );
  draw();
}

function studyLabel(n) {
  const s = n.srs;
  if (!s || s.status === 'new') return 'Đang học · thẻ mới';
  if (s.status === 'known') return 'Đã thuộc';
  const left = s.dueAt - Date.now();
  return left <= 0 ? 'Đến hạn ôn' : `Ôn sau ${formatInterval(left)}`;
}

/** Xóa = đánh dấu deleted để extension cũng xóa theo khi đồng bộ. */
async function deleteNote(n) {
  const { error } = await sb.from('notes').update({ deleted: true, data: {}, updated_at: Date.now() }).eq('id', n.id);
  if (error) throw error;
  notes = notes.filter((x) => x.id !== n.id);
}

// ---------- Sao lưu ----------
function renderBackup() {
  const status = el('p', { class: 'muted' });
  const file = el('input', { type: 'file', accept: 'application/json', hidden: true });

  const download = () => {
    const data = {
      app: 'vocalearn',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      lessons: Object.fromEntries(lessons.map((l) => [l.videoId, l])),
      notes: Object.fromEntries(notes.map((n) => [n.id, n])),
    };
    const a = el('a', {
      href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })),
      download: `vocalearn-backup-${new Date().toISOString().slice(0, 10)}.json`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
    status.textContent = `Đã tải ${notes.length} note, ${lessons.length} bài.`;
  };

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data?.app !== 'vocalearn') throw new Error('File không phải bản sao lưu VocaLearn.');
      status.textContent = 'Đang nhập…';
      const importedNotes = Object.values(data.notes ?? {}).filter((n) => n?.id && n.updatedAt);
      await saveNotes(importedNotes);
      const lessonRows = Object.values(data.lessons ?? {}).map((l) => ({
        video_id: l.videoId,
        data: l,
        updated_at: l.updatedAt ?? l.lastWatchedAt ?? Date.now(),
      }));
      for (let i = 0; i < lessonRows.length; i += 500) {
        const { error } = await sb
          .from('lessons')
          .upsert(lessonRows.slice(i, i + 500), { onConflict: 'user_id,video_id' });
        if (error) throw error;
      }
      await loadData();
      status.className = 'ok';
      status.textContent = `Đã nhập ${importedNotes.length} note, ${lessonRows.length} bài (bản cũ hơn dữ liệu hiện có được bỏ qua).`;
    } catch (err) {
      status.className = 'err';
      status.textContent = err.message;
    }
    file.value = '';
  });

  show(
    el('h1', {}, 'Sao lưu'),
    el(
      'div',
      { class: 'card' },
      el('h2', {}, 'Tải bản sao lưu'),
      el(
        'p',
        { class: 'muted' },
        'File JSON cùng định dạng với nút "Xuất JSON" của extension, nhập lại được ở cả hai nơi.',
      ),
      el('button', { class: 'primary', onclick: download }, 'Tải file JSON'),
    ),
    el(
      'div',
      { class: 'card' },
      el('h2', {}, 'Nhập từ file'),
      el('p', { class: 'muted' }, 'Gộp vào dữ liệu trên mây; note nào mới hơn thì giữ.'),
      el('button', { onclick: () => file.click() }, 'Chọn file JSON'),
      file,
    ),
    status,
  );
}

// ---------- Điều hướng ----------
const routes = { '': renderHome, study: renderStudy, notes: renderNotes, backup: renderBackup };

async function route() {
  unmountStudy?.();
  unmountStudy = null;
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  document.getElementById('nav').hidden = !session;
  if (!session) return renderAuth();
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#/${path}`));
  (routes[path] ?? renderHome)(new URLSearchParams(query));
}

async function onSession(next) {
  const changedUser = next?.user?.id !== session?.user?.id;
  const firstRun = !routed;
  session = next;
  routed = true;
  // Làm mới token (TOKEN_REFRESHED) không vẽ lại trang, để không cắt ngang phiên học.
  if (!changedUser && !firstRun) return;
  if (session && changedUser) {
    show(el('p', { class: 'muted' }, 'Đang tải dữ liệu…'));
    try {
      await loadData();
    } catch (err) {
      show(
        el('div', { class: 'card' }, el('p', { class: 'err' }, `Không tải được dữ liệu: ${err.message}`)),
        el('p', { class: 'muted' }, 'Kiểm tra web/config.js và đã chạy supabase/migrations/0001_vocalearn.sql chưa.'),
      );
      return;
    }
  }
  route();
}

document.getElementById('logout').addEventListener('click', () => sb.auth.signOut());
window.addEventListener('hashchange', route);
// Quay lại tab: tải lại để thấy thay đổi từ extension.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && session && !location.hash.startsWith('#/study')) {
    await loadData().catch(() => {});
    route();
  }
});

if (SUPABASE_URL.includes('YOUR-PROJECT')) {
  show(
    el(
      'div',
      { class: 'card' },
      el('h1', {}, 'Chưa cấu hình'),
      el('p', {}, 'Điền SUPABASE_URL và SUPABASE_ANON_KEY trong web/config.js.'),
    ),
  );
} else {
  sb.auth.onAuthStateChange((_event, next) => {
    // Không await trong callback của Supabase (tránh khóa phiên); chạy ở vòng sau.
    setTimeout(() => onSession(next), 0);
  });
}

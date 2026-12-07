// Kho dữ liệu trong chrome.storage.local (SRS – Mô hình dữ liệu; FR-13 – FR-19, FR-26).
// Chỉ service worker ghi dữ liệu; trang khác gửi message tới service worker.
// Mọi trạng thái cần giữ phải nằm ở đây vì service worker MV3 có thể bị tắt bất cứ lúc nào.
//
// Đồng bộ: mỗi lần ghi từ người dùng đánh dấu `dirty` (và `tombstones` khi xóa) để sync.js đẩy lên;
// dữ liệu kéo từ Supabase vào bằng applyRemote() thì KHÔNG đánh dấu, tránh đẩy ngược vô hạn.

import { STORAGE_KEYS as K, DEFAULT_SETTINGS } from '../shared/constants.js';
import { newId } from '../shared/hash.js';
import { VocaError, ERR } from '../shared/errors.js';
import { reviewPatch, studyPatch } from '../shared/sm2.js';

const area = chrome.storage.local;

// Hàng đợi ghi tuần tự để hai lần lưu liền nhau không ghi đè lẫn nhau.
let queue = Promise.resolve();
function serial(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

async function read(key, fallback) {
  const got = await area.get(key);
  return got[key] ?? fallback;
}

/** Hàm được gọi sau mỗi lần dữ liệu học thay đổi (service worker dùng để hẹn đồng bộ). */
let onLocalChange = () => {};
export function setChangeListener(fn) {
  onLocalChange = fn;
}

/** Ghi kèm đánh dấu dirty trong cùng một lần set. Gọi bên trong serial(). */
async function writeWithDirty(values, { notes = [], lessons = [] } = {}) {
  const dirty = await read(K.dirty, { notes: {}, lessons: {} });
  notes.forEach((id) => (dirty.notes[id] = true));
  lessons.forEach((id) => (dirty.lessons[id] = true));
  await area.set({ ...values, [K.dirty]: dirty });
  try {
    onLocalChange();
  } catch {
    // không để lỗi hẹn đồng bộ làm hỏng việc lưu
  }
}

// ---------- Settings ----------
export async function getSettings() {
  const settings = { ...DEFAULT_SETTINGS, ...(await read(K.settings, {})) };
  settings.apiKeys = { ...DEFAULT_SETTINGS.apiKeys, ...(settings.apiKeys ?? {}) };
  if (settings.apiKey && !settings.apiKeys.anthropic) settings.apiKeys.anthropic = settings.apiKey;
  return settings;
}

export function updateSettings(patch) {
  return serial(async () => {
    const current = await getSettings();
    const next = { ...current, ...patch };
    if (patch.apiKeys) next.apiKeys = { ...current.apiKeys, ...patch.apiKeys };
    await area.set({ [K.settings]: next });
    return next;
  });
}

const mask = (key) => (key ? `${key.slice(0, 3)}...${key.slice(-4)}` : '');

/** Che API key trước khi gửi ra ngoài service worker (NFR-04). */
export function toPublicSettings(s) {
  const { apiKey: _legacy, apiKeys = {}, ...rest } = s;
  return {
    ...rest,
    apiKeys: undefined,
    hasApiKey: Object.values(apiKeys).some(Boolean) || Boolean(s.apiKey),
    apiKeyMasked: mask(s.apiKey || apiKeys.anthropic),
    apiKeyMasks: Object.fromEntries(Object.entries(apiKeys).map(([provider, key]) => [provider, mask(key)])),
  };
}

// ---------- Lessons & Notes ----------
export async function listLessons() {
  const lessons = await read(K.lessons, {});
  return Object.values(lessons).sort((a, b) => b.lastWatchedAt - a.lastWatchedAt); // FR-15
}

export async function listNotes() {
  return Object.values(await read(K.notes, {}));
}

export async function notesByVideo(videoId) {
  return (await listNotes()).filter((n) => n.videoId === videoId).sort((a, b) => a.timeSec - b.timeSec);
}

export async function getNote(id) {
  const note = (await read(K.notes, {}))[id];
  if (!note) throw new VocaError(ERR.NOT_FOUND);
  return note;
}

/**
 * Lưu note; trùng nội dung + loại trong cùng video thì cập nhật note cũ (FR-13).
 * `note.study = true` thì đưa luôn vào danh sách học (giữ tiến độ cũ nếu đã có).
 * @param {object} note  chưa cần id/createdAt
 * @param {{ videoId: string, title: string, channel: string, lang: string }} lesson
 */
export function saveNote(note, lesson) {
  return serial(async () => {
    const [notes, lessons] = await Promise.all([read(K.notes, {}), read(K.lessons, {})]);
    const now = Date.now();
    const key = (n) => `${n.videoId}|${n.type}|${n.text.trim().toLowerCase()}`;
    const existing = Object.values(notes).find((n) => key(n) === key(note));
    const { study, ...fields } = note;
    let saved = existing
      ? { ...existing, ...fields, id: existing.id, createdAt: existing.createdAt, updatedAt: now }
      : { status: 'new', userNote: '', study: false, ...fields, id: newId(), createdAt: now, updatedAt: now };
    if (study) saved = { ...saved, ...studyPatch(saved, true, now) };
    notes[saved.id] = saved;
    lessons[lesson.videoId] = { ...lessons[lesson.videoId], ...lesson, lastWatchedAt: now, updatedAt: now };
    await writeWithDirty({ [K.notes]: notes, [K.lessons]: lessons }, { notes: [saved.id], lessons: [lesson.videoId] });
    return saved;
  });
}

export function updateNote(id, patch) {
  return serial(async () => {
    const notes = await read(K.notes, {});
    if (!notes[id]) throw new VocaError(ERR.NOT_FOUND);
    const { id: _ignore, createdAt: _c, ...safe } = patch;
    notes[id] = { ...notes[id], ...safe, updatedAt: Date.now() };
    await writeWithDirty({ [K.notes]: notes }, { notes: [id] });
    return notes[id];
  });
}

/** Thêm/bỏ một hoặc nhiều note khỏi danh sách học (FR-26). */
export function setStudy(ids, study) {
  return serial(async () => {
    const notes = await read(K.notes, {});
    const now = Date.now();
    const changed = [];
    for (const id of [].concat(ids)) {
      if (!notes[id]) continue;
      notes[id] = { ...notes[id], ...studyPatch(notes[id], study, now), updatedAt: now };
      changed.push(id);
    }
    await writeWithDirty({ [K.notes]: notes }, { notes: changed });
    return changed.map((id) => notes[id]);
  });
}

/** Chấm một thẻ flashcard theo SM-2 (FR-26). */
export function reviewNote(id, rating) {
  return serial(async () => {
    const notes = await read(K.notes, {});
    if (!notes[id]) throw new VocaError(ERR.NOT_FOUND);
    const now = Date.now();
    notes[id] = { ...notes[id], ...reviewPatch(notes[id], rating, now), updatedAt: now };
    await writeWithDirty({ [K.notes]: notes }, { notes: [id] });
    return notes[id];
  });
}

export function deleteNote(id) {
  return serial(async () => {
    const [notes, tombstones] = await Promise.all([read(K.notes, {}), read(K.tombstones, {})]);
    delete notes[id];
    tombstones[id] = Date.now();
    await writeWithDirty({ [K.notes]: notes, [K.tombstones]: tombstones });
    return true;
  });
}

// ---------- Cache (FR-12) ----------
export const readCache = () => read(K.cache, {});
export const writeCache = (map) => serial(() => area.set({ [K.cache]: map }));

// ---------- Sao lưu (FR-19) ----------
export async function exportAll() {
  const [lessons, notes, settings] = await Promise.all([read(K.lessons, {}), read(K.notes, {}), getSettings()]);
  const { apiKey: _never, apiKeys: _keys, ...safeSettings } = settings; // không bao giờ xuất API key
  return {
    app: 'vocalearn',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    lessons,
    notes,
    settings: safeSettings,
  };
}

export function importAll(data) {
  return serial(async () => {
    if (data?.app !== 'vocalearn' || typeof data.notes !== 'object' || typeof data.lessons !== 'object') {
      throw new VocaError(ERR.BAD_RESPONSE, 'File sao lưu không hợp lệ');
    }
    // Gộp với dữ liệu hiện có; bản mới hơn (updatedAt) thắng.
    const [notes, lessons] = await Promise.all([read(K.notes, {}), read(K.lessons, {})]);
    const changedNotes = [];
    for (const n of Object.values(data.notes)) {
      if (!notes[n.id] || (n.updatedAt ?? 0) >= (notes[n.id].updatedAt ?? 0)) {
        notes[n.id] = n;
        changedNotes.push(n.id);
      }
    }
    Object.assign(lessons, data.lessons);
    await writeWithDirty(
      { [K.notes]: notes, [K.lessons]: lessons },
      { notes: changedNotes, lessons: Object.keys(data.lessons) },
    );
    return { lessons: Object.keys(lessons).length, notes: Object.keys(notes).length };
  });
}

// ---------- Đồng bộ (sync.js dùng) ----------
export const getSyncState = () => read(K.sync, {});
export const setSyncState = (patch) =>
  serial(async () => {
    const next = { ...(await read(K.sync, {})), ...patch };
    await area.set({ [K.sync]: next });
    return next;
  });

/** Đánh dấu toàn bộ dữ liệu cần đẩy lên (lần đầu đăng nhập hoặc đổi tài khoản). */
export function markAllDirty() {
  return serial(async () => {
    const [notes, lessons] = await Promise.all([read(K.notes, {}), read(K.lessons, {})]);
    const dirty = {
      notes: Object.fromEntries(Object.keys(notes).map((id) => [id, true])),
      lessons: Object.fromEntries(Object.keys(lessons).map((id) => [id, true])),
    };
    await area.set({ [K.dirty]: dirty });
  });
}

/** Những gì đã đổi ở máy này mà chưa đẩy lên. */
export async function pendingChanges() {
  const [notes, lessons, dirty, tombstones] = await Promise.all([
    read(K.notes, {}),
    read(K.lessons, {}),
    read(K.dirty, { notes: {}, lessons: {} }),
    read(K.tombstones, {}),
  ]);
  return {
    notes: Object.keys(dirty.notes)
      .map((id) => notes[id])
      .filter(Boolean),
    lessons: Object.keys(dirty.lessons)
      .map((id) => lessons[id])
      .filter(Boolean),
    tombstones: Object.entries(tombstones).map(([id, deletedAt]) => ({ id, deletedAt })),
  };
}

/** Bỏ đánh dấu những mục đã đẩy lên, trừ khi chúng lại bị sửa trong lúc đang đẩy. */
export function clearPushed(pushed) {
  return serial(async () => {
    const [notes, lessons, dirty, tombstones] = await Promise.all([
      read(K.notes, {}),
      read(K.lessons, {}),
      read(K.dirty, { notes: {}, lessons: {} }),
      read(K.tombstones, {}),
    ]);
    for (const n of pushed.notes) if (notes[n.id]?.updatedAt === n.updatedAt) delete dirty.notes[n.id];
    for (const l of pushed.lessons) if (lessons[l.videoId]?.updatedAt === l.updatedAt) delete dirty.lessons[l.videoId];
    for (const t of pushed.tombstones) if (tombstones[t.id] === t.deletedAt) delete tombstones[t.id];
    await area.set({ [K.dirty]: dirty, [K.tombstones]: tombstones });
  });
}

/**
 * Gộp dữ liệu kéo về từ Supabase: bản có updatedAt mới hơn thắng (last-write-wins).
 * @param {{ notes: Array<{ id: string, deleted: boolean, updatedAt: number, data: object }>,
 *           lessons: Array<{ videoId: string, updatedAt: number, data: object }> }} remote
 */
export function applyRemote(remote) {
  return serial(async () => {
    const [notes, lessons, tombstones] = await Promise.all([
      read(K.notes, {}),
      read(K.lessons, {}),
      read(K.tombstones, {}),
    ]);
    let applied = 0;
    for (const r of remote.notes) {
      const localTs = notes[r.id]?.updatedAt ?? tombstones[r.id] ?? -1;
      if (r.updatedAt <= localTs) continue;
      if (r.deleted) delete notes[r.id];
      else notes[r.id] = { ...r.data, id: r.id, updatedAt: r.updatedAt };
      delete tombstones[r.id];
      applied++;
    }
    for (const r of remote.lessons) {
      if (r.updatedAt <= (lessons[r.videoId]?.updatedAt ?? -1)) continue;
      lessons[r.videoId] = { ...r.data, videoId: r.videoId, updatedAt: r.updatedAt };
      applied++;
    }
    if (applied) await area.set({ [K.notes]: notes, [K.lessons]: lessons, [K.tombstones]: tombstones });
    return applied;
  });
}

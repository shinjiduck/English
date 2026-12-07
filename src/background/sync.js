// Đồng bộ extension <-> Supabase. Luồng: kéo thay đổi mới (theo cột rev) -> gộp -> đẩy thay đổi ở máy này.
// Xung đột: bản có updatedAt mới hơn thắng, ở cả máy (store.applyRemote) lẫn database (trigger vl_lww).
// Bảng và quyền: supabase/migrations/0001_vocalearn.sql.

import { VocaError, ERR } from '../shared/errors.js';
import * as store from './store.js';
import { createSupabaseClient } from './supabase-rest.js';

const PAGE = 1000;
const CHUNK = 500;
let running = null;

function client(st, fetchImpl) {
  if (!st.url || !st.anonKey) throw new VocaError(ERR.SYNC_NOT_CONFIGURED);
  return createSupabaseClient({ url: st.url, anonKey: st.anonKey, fetchImpl });
}

/** Lưu URL + anon key của project Supabase. Đổi project thì đăng xuất. */
export async function configure({ url, anonKey }) {
  const st = await store.getSyncState();
  const changed = st.url !== url || st.anonKey !== anonKey;
  await store.setSyncState({
    url: url.trim(),
    anonKey: anonKey.trim(),
    ...(changed ? { accessToken: null, refreshToken: null, userId: null, email: null } : {}),
  });
  return publicStatus();
}

export async function signIn({ email, password }, { fetchImpl } = {}) {
  const st = await store.getSyncState();
  const session = await client(st, fetchImpl).signIn(email, password);
  const sameUser = st.lastUserId && st.lastUserId === session.userId;
  await store.setSyncState({
    ...session,
    lastUserId: session.userId,
    ...(sameUser ? {} : { cursorNotes: 0, cursorLessons: 0 }),
  });
  // Đẩy toàn bộ dữ liệu ở máy này lên lần đầu (trigger trên database bỏ qua bản cũ hơn).
  if (!sameUser) await store.markAllDirty();
  await syncNow({ fetchImpl }).catch(() => {});
  return publicStatus();
}

export async function signOut() {
  await store.setSyncState({ accessToken: null, refreshToken: null, expiresAt: 0 });
  return publicStatus();
}

async function ensureToken(st, sb) {
  if (!st.refreshToken) throw new VocaError(ERR.SYNC_AUTH);
  if (st.accessToken && st.expiresAt - 60 > Date.now() / 1000) return st.accessToken;
  try {
    const session = await sb.refresh(st.refreshToken);
    await store.setSyncState(session);
    return session.accessToken;
  } catch (err) {
    if (err.code === ERR.SYNC_AUTH) await store.setSyncState({ accessToken: null, refreshToken: null });
    throw err;
  }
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
  updated_at: n.updatedAt ?? Date.now(),
});
const tombstoneRow = (t) => ({ id: t.id, deleted: true, data: {}, updated_at: t.deletedAt });
const lessonRow = (l) => ({ video_id: l.videoId, data: l, updated_at: l.updatedAt ?? l.lastWatchedAt ?? Date.now() });

const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** Kéo mọi dòng có rev > cursor, theo trang. */
async function pullTable(sb, token, table, cols, cursor) {
  const rows = [];
  for (;;) {
    const page = await sb.select(table, `select=${cols}&rev=gt.${cursor}&order=rev.asc&limit=${PAGE}`, token);
    rows.push(...page);
    if (page.length) cursor = page[page.length - 1].rev;
    if (page.length < PAGE) return { rows, cursor };
  }
}

/**
 * Đồng bộ một lần. Gọi chồng nhau thì dùng chung lần đang chạy.
 * @returns {Promise<{ pulled: number, pushed: number }>}
 */
export function syncNow({ fetchImpl } = {}) {
  running ??= doSync(fetchImpl).finally(() => (running = null));
  return running;
}

async function doSync(fetchImpl) {
  const st = await store.getSyncState();
  const sb = client(st, fetchImpl);
  try {
    const token = await ensureToken(st, sb);

    // 1. Kéo về
    const notes = await pullTable(sb, token, 'notes', 'id,deleted,data,updated_at,rev', st.cursorNotes ?? 0);
    const lessons = await pullTable(sb, token, 'lessons', 'video_id,data,updated_at,rev', st.cursorLessons ?? 0);
    const pulled = await store.applyRemote({
      notes: notes.rows.map((r) => ({ id: r.id, deleted: r.deleted, updatedAt: Number(r.updated_at), data: r.data })),
      lessons: lessons.rows.map((r) => ({ videoId: r.video_id, updatedAt: Number(r.updated_at), data: r.data })),
    });
    await store.setSyncState({ cursorNotes: notes.cursor, cursorLessons: lessons.cursor });

    // 2. Đẩy lên
    const pending = await store.pendingChanges();
    for (const part of chunks(pending.notes.map(noteRow), CHUNK)) await sb.upsert('notes', part, 'id', token);
    for (const part of chunks(pending.tombstones.map(tombstoneRow), CHUNK)) await sb.upsert('notes', part, 'id', token);
    for (const part of chunks(pending.lessons.map(lessonRow), CHUNK))
      await sb.upsert('lessons', part, 'user_id,video_id', token);
    await store.clearPushed(pending);

    const pushed = pending.notes.length + pending.tombstones.length + pending.lessons.length;
    await store.setSyncState({ lastSyncAt: Date.now(), lastError: null });
    return { pulled, pushed };
  } catch (err) {
    const code = err instanceof VocaError ? err.code : ERR.SYNC_FAILED;
    await store.setSyncState({ lastError: code, lastErrorAt: Date.now() });
    throw err instanceof VocaError ? err : new VocaError(ERR.SYNC_FAILED, String(err?.message ?? err));
  }
}

/** Trạng thái an toàn để gửi ra trang Cài đặt/Popup: không có token. */
export async function publicStatus() {
  const st = await store.getSyncState();
  const pending = await store.pendingChanges();
  return {
    url: st.url ?? '',
    hasAnonKey: Boolean(st.anonKey),
    configured: Boolean(st.url && st.anonKey),
    signedIn: Boolean(st.refreshToken),
    email: st.email ?? null,
    webUrl: st.webUrl ?? '',
    lastSyncAt: st.lastSyncAt ?? null,
    lastError: st.lastError ?? null,
    pending: pending.notes.length + pending.lessons.length + pending.tombstones.length,
  };
}

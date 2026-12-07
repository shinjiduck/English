// Hợp đồng message giữa content script / trang extension và service worker.
// Mọi gọi API, cache và GHI dữ liệu đều đi qua service worker (SRS – Mô tả tổng quan).

export const MSG = Object.freeze({
  // M2 – Note và giải thích
  EXPLAIN: 'explain', // { lang, type, text, context } -> ExplainResult
  // M3 – Lưu trữ và Sổ từ
  NOTE_SAVE: 'note/save', // { note, lesson } -> Note
  NOTE_UPDATE: 'note/update', // { id, patch } -> Note
  NOTE_DELETE: 'note/delete', // { id } -> true
  NOTE_REEXPLAIN: 'note/reexplain', // { id } -> Note
  NOTE_SET_STUDY: 'note/setStudy', // { ids: string|string[], study: boolean } -> Note[]
  NOTE_REVIEW: 'note/review', // { id, rating: 'again'|'hard'|'good'|'easy' } -> Note
  NOTES_BY_VIDEO: 'notes/byVideo', // { videoId } -> Note[]
  NOTES_LIST: 'notes/list', // {} -> Note[]
  LESSONS_LIST: 'lessons/list', // {} -> Lesson[]
  DATA_EXPORT: 'data/export', // {} -> object
  DATA_IMPORT: 'data/import', // { data } -> { lessons, notes }
  // M4 – Cài đặt
  SETTINGS_GET: 'settings/get', // {} -> PublicSettings (key đã che)
  SETTINGS_SET: 'settings/set', // { patch } -> PublicSettings
  TRANSCRIPT_TOGGLE: 'transcript/toggle', // popup -> content script bật/tắt ngay
  API_KEY_TEST: 'apiKey/test', // { apiKey? } -> { ok }
  // Đồng bộ Supabase
  SYNC_STATUS: 'sync/status', // {} -> SyncStatus (không có token)
  SYNC_CONFIGURE: 'sync/configure', // { url, anonKey, webUrl? } -> SyncStatus
  SYNC_SIGN_IN: 'sync/signIn', // { email, password } -> SyncStatus
  SYNC_SIGN_OUT: 'sync/signOut', // {} -> SyncStatus
  SYNC_NOW: 'sync/now', // {} -> { pulled, pushed }
});

/**
 * Gửi message tới service worker. Luôn trả `{ ok: true, data }` hoặc `{ ok: false, error }`.
 * @param {string} type
 * @param {object} [payload]
 */
export async function send(type, payload = {}) {
  try {
    const res = await chrome.runtime.sendMessage({ type, payload });
    return res ?? { ok: false, error: { code: 'UNKNOWN', message: 'Không có phản hồi từ extension.' } };
  } catch (err) {
    // Thường gặp khi extension vừa được cập nhật và trang chưa tải lại.
    return { ok: false, error: { code: 'UNKNOWN', message: 'Extension vừa cập nhật – tải lại trang.' } };
  }
}

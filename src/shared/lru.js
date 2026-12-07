// Cache LRU trên một object thường để lưu thẳng vào chrome.storage (FR-12, SRS – Cache).
// Hàm thuần, không đụng chrome.*: test bằng Node.

/**
 * @typedef {{ v: any, t: number }} Entry  v = giá trị, t = lần dùng gần nhất (ms)
 * @typedef {Record<string, Entry>} CacheMap
 */

/** Lấy giá trị và trả map đã cập nhật thời điểm dùng. */
export function lruGet(map, key, now = Date.now()) {
  const entry = map[key];
  if (!entry) return { value: undefined, map };
  return { value: entry.v, map: { ...map, [key]: { v: entry.v, t: now } } };
}

/** Thêm/ghi đè rồi xóa các mục cũ nhất nếu vượt `max`. */
export function lruPut(map, key, value, max, now = Date.now()) {
  const next = { ...map, [key]: { v: value, t: now } };
  const keys = Object.keys(next);
  if (keys.length <= max) return next;
  keys
    .sort((a, b) => next[a].t - next[b].t)
    .slice(0, keys.length - max)
    .forEach((k) => delete next[k]);
  return next;
}

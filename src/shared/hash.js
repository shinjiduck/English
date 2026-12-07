// Mã băm SHA-256 dạng hex, dùng làm khóa cache (FR-12). Chạy được trong trình duyệt và Node 20+.

export async function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Chuẩn hóa để "Run", "run " và "run" trùng khóa. */
export function normalizeText(text) {
  return String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Khóa cache = băm(lang + type + text + context) theo SRS. */
export function cacheKey({ lang, type, text, context }) {
  return sha256([lang, type, normalizeText(text), normalizeText(context)].join('␟'));
}

/** Mã note ngẫu nhiên. */
export function newId() {
  return crypto.randomUUID();
}

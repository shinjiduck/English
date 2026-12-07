// Lớp 1 (FR-01, FR-02): tải file phụ đề từ danh sách caption track của player.
// Nguồn không chính thức: YouTube đổi cách hoạt động thì sửa file này, các lớp khác giữ nguyên.

import { parseJson3, mergeIntoSentences } from '../../../shared/cues.js';

/**
 * Ưu tiên phụ đề tiếng Anh do người làm tạo, sau đó đến phụ đề tự động (FR-01).
 * @param {Array<{ baseUrl: string, lang: string, kind: string }>} tracks
 */
export function pickTrack(tracks, lang = 'en') {
  const sameLang = tracks.filter((t) => t.lang === lang || t.lang?.startsWith(`${lang}-`));
  return sameLang.find((t) => t.kind !== 'asr') ?? sameLang.find((t) => t.kind === 'asr') ?? null;
}

/** @returns {Promise<import('../../../shared/cues.js').Cue[] | null>} */
export async function fromCaptionTrack(info, lang = 'en') {
  const track = pickTrack(info?.tracks ?? [], lang);
  if (!track) return null;
  const url = new URL(track.baseUrl);
  url.searchParams.set('fmt', 'json3');
  const res = await fetch(url.toString(), { credentials: 'include' });
  if (!res.ok) return null;
  const text = await res.text();
  if (!text) return null; // YouTube đôi khi trả rỗng -> chuyển lớp 2
  const cues = parseJson3(JSON.parse(text));
  if (!cues.length) return null;
  return track.kind === 'asr' ? mergeIntoSentences(cues) : cues;
}

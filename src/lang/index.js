// Danh sách language pack. Thêm ngôn ngữ = thêm thư mục + một dòng ở đây (NFR-11, FR-29).
import en from './en/index.js';

const PACKS = { en };

/** @returns {import('./types.js').LanguagePack} */
export function getLanguagePack(id = 'en') {
  return PACKS[id] ?? PACKS.en;
}

export const AVAILABLE_LANGS = Object.values(PACKS).map((p) => ({ id: p.id, name: p.name }));

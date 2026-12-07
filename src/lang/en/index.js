// Language pack tiếng Anh. Mọi thứ riêng cho một ngôn ngữ nằm ở đây (NFR-11):
// tách từ, câu lệnh AI, từ điển dự phòng, giọng đọc.

import { SYSTEM_PROMPT, buildUserMessage } from './prompt.js';
import { EXPLAIN_SCHEMA } from './schema.js';

const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

/** @type {import('../types.js').LanguagePack} */
export default {
  id: 'en',
  name: 'Tiếng Anh',
  bcp47: 'en-US',

  /** Tách câu thành token để bấm từng từ (FR-06). Giữ vị trí để dựng lại câu khi hiển thị. */
  tokenize(text) {
    return [...text.matchAll(WORD_RE)].map((m) => ({ word: m[0], start: m.index, end: m.index + m[0].length }));
  },

  countWords(text) {
    return (text.match(WORD_RE) ?? []).length;
  },

  systemPrompt: SYSTEM_PROMPT,
  buildUserMessage,
  schema: EXPLAIN_SCHEMA,

  /**
   * Tra khi không có AI (FR-10): Free Dictionary API + MyMemory dịch sang tiếng Việt.
   * Trả kết quả cùng cấu trúc với EXPLAIN_SCHEMA, trường nào không có thì để trống.
   */
  async fallbackLookup({ type, text, context }) {
    const word = text.trim();
    const [dict, contextVi, meaningVi] = await Promise.all([
      type === 'word' ? fetchDictionary(word) : null,
      translate(context),
      translate(word),
    ]);
    const entry = dict?.[0];
    const meaning = entry?.meanings?.[0];
    const def = meaning?.definitions?.[0];
    return {
      lemma: entry?.word ?? word,
      kind: meaning?.partOfSpeech ?? '',
      ipa: entry?.phonetic ?? entry?.phonetics?.find((p) => p.text)?.text ?? '',
      pronVi: '',
      meaningContext: '',
      meaningCommon: [meaningVi, def?.definition].filter(Boolean).join(' – '),
      contextVi: contextVi ?? '',
      examples: def?.example ? [{ en: def.example, vi: '' }] : [],
      forms: [],
      tip: 'Chưa có nghĩa theo ngữ cảnh.',
    };
  },
};

async function fetchDictionary(word) {
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
    );
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function translate(text) {
  if (!text) return null;
  try {
    const url = `https://api.mymemory.translated.net/get?langpair=en|vi&q=${encodeURIComponent(text.slice(0, 450))}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    return json?.responseData?.translatedText ?? null;
  } catch {
    return null;
  }
}

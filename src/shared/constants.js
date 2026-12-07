// Hằng số dùng chung. Không import chrome.* ở file này để test được bằng Node.

/** Các endpoint AI; chỉ service worker được phép gọi (NFR-04). */
export const ANTHROPIC_VERSION = '2026-10-21';
export const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

export const PROVIDERS = {
  anthropic: { label: 'Claude (Anthropic)', defaultModel: 'claude-haiku-5-5' },
  gemini: { label: 'Gemini (Google)', defaultModel: 'gemini-2.5-flash' },
  openai: { label: 'OpenAI / ChatGPT', defaultModel: 'gpt-4o-mini' },
};

/** Model cho phép chọn trong Cài đặt; giá chỉ là ước tính (FR-22). */
export const MODELS = {
  'claude-haiku-5-5': { provider: 'anthropic', label: 'Claude Haiku 5.5 – rẻ, nhanh', inUsd: 0.1, outUsd: 0.5 },
  'claude-sonnet-5-5': { provider: 'anthropic', label: 'Claude Sonnet 5.5 – kỹ hơn', inUsd: 2, outUsd: 10 },
  'gemini-2.5-flash': { provider: 'gemini', label: 'Gemini 2.5 Flash', inUsd: 0.3, outUsd: 2.5 },
  'gemini-2.5-pro': { provider: 'gemini', label: 'Gemini 2.5 Pro', inUsd: 1.25, outUsd: 10 },
  'gpt-4o-mini': { provider: 'openai', label: 'GPT-4o mini', inUsd: 0.15, outUsd: 0.6 },
  'gpt-4o': { provider: 'openai', label: 'GPT-4o', inUsd: 2.5, outUsd: 10 },
};
export const DEFAULT_MODEL = 'claude-haiku-5-5';

/** Tỷ giá quy đổi để hiện chi phí bằng VNĐ. Chỉnh khi tỷ giá thay đổi nhiều. */
export const USD_TO_VND = 25500;

/** Giới hạn token đầu ra cho một lần tra (NFR-12 ~1.000 token nội dung + chỗ cho suy nghĩ). */
export const LOOKUP_MAX_TOKENS = 1200;
/** Effort thấp để thẻ hiện dưới 3 giây (NFR-02). */
export const LOOKUP_EFFORT = 'low';

export const CACHE_MAX_ENTRIES = 2000; // SRS – Cache
export const SEEK_BACK_SEC = 2; // FR-18
export const PHRASE_MIN_WORDS = 2; // FR-06
export const PHRASE_MAX_WORDS = 8; // FR-06
export const HIGHLIGHT_INTERVAL_MS = 200; // FR-04: tối thiểu 4 lần/giây
export const AUTOSCROLL_PAUSE_MS = 5000; // FR-04

/** Các khóa trong chrome.storage.local (SRS – Mô hình dữ liệu). */
export const STORAGE_KEYS = Object.freeze({
  lessons: 'lessons',
  notes: 'notes',
  cache: 'cache',
  settings: 'settings',
  // Đồng bộ Supabase
  tombstones: 'tombstones', // { [noteId]: deletedAt } note đã xóa, chờ đẩy lên
  dirty: 'dirty', // { notes: { [id]: true }, lessons: { [videoId]: true } } đã đổi, chờ đẩy lên
  sync: 'sync', // cấu hình + phiên đăng nhập + con trỏ đồng bộ (chỉ service worker đọc)
});

export const DEFAULT_SETTINGS = Object.freeze({
  provider: 'anthropic',
  model: DEFAULT_MODEL,
  apiKeys: { anthropic: '', gemini: '', openai: '' },
  // apiKey giữ để tương thích dữ liệu cũ; code mới dùng apiKeys.
  apiKey: '',
  voiceName: '',
  rate: 0.9,
  lang: 'en',
  transcriptEnabled: true,
  newPerDay: 20, // số thẻ mới mỗi ngày (docs/STUDY_MODE.md)
  usage: {}, // { 'YYYY-MM': { calls, inputTokens, outputTokens, usd } }
});

export const NOTE_TYPES = /** @type {const} */ (['word', 'phrase', 'sentence']);
export const NOTE_STATUS = /** @type {const} */ (['new', 'learning', 'known']);

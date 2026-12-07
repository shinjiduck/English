// Kiểu dữ liệu (JSDoc) cho language pack. File này không chạy gì, chỉ để VS Code gợi ý code.

/**
 * @typedef {object} LanguagePack
 * @property {string} id            mã ngôn ngữ: en, zh, ja
 * @property {string} name          tên hiển thị tiếng Việt
 * @property {string} bcp47         mã giọng đọc cho speechSynthesis
 * @property {(text: string) => Array<{ word: string, start: number, end: number }>} tokenize
 * @property {(text: string) => number} countWords
 * @property {string} systemPrompt
 * @property {(req: { type: string, text: string, context: string }) => string} buildUserMessage
 * @property {object} schema        JSON Schema cho output_config.format
 * @property {(req: { type: string, text: string, context: string }) => Promise<object>} fallbackLookup
 */

export {};

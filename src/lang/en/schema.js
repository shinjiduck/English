// JSON Schema cho kết quả giải thích (FR-09). Dùng với `output_config.format` của Claude
// để luôn nhận về JSON đúng cấu trúc. Tên trường khớp Note trong SRS – Mô hình dữ liệu.

const str = { type: 'string' };

export const EXPLAIN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'lemma',
    'kind',
    'ipa',
    'pronVi',
    'meaningContext',
    'meaningCommon',
    'contextVi',
    'examples',
    'forms',
    'tip',
  ],
  properties: {
    lemma: str, // dạng gốc: ran -> run
    kind: str, // từ loại hoặc loại cụm: noun, phrasal verb, thành ngữ, tiếng lóng, cụm thường, câu
    ipa: str,
    pronVi: str, // cách đọc kiểu Việt, âm nhấn viết hoa: PHÂY-tồl
    meaningContext: str, // nghĩa trong câu này
    meaningCommon: str, // nghĩa phổ biến
    contextVi: str, // dịch câu gốc
    examples: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['en', 'vi'],
        properties: { en: str, vi: str },
      },
    },
    forms: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['word', 'pos', 'vi'],
        properties: { word: str, pos: str, vi: str },
      },
    },
    tip: str, // mẹo phát âm hoặc lỗi hay gặp; câu: cấu trúc + tình huống dùng
  },
};

// Lỗi có mã + thông báo tiếng Việt kèm cách xử lý (NFR-06, PRD – Trạng thái chờ và lỗi).

export const ERR = Object.freeze({
  NO_API_KEY: 'NO_API_KEY',
  INVALID_API_KEY: 'INVALID_API_KEY',
  RATE_LIMITED: 'RATE_LIMITED',
  OVERLOADED: 'OVERLOADED',
  NETWORK: 'NETWORK',
  BAD_RESPONSE: 'BAD_RESPONSE',
  REFUSED: 'REFUSED',
  NO_CAPTIONS: 'NO_CAPTIONS',
  NOT_FOUND: 'NOT_FOUND',
  SYNC_NOT_CONFIGURED: 'SYNC_NOT_CONFIGURED',
  SYNC_AUTH: 'SYNC_AUTH',
  SYNC_FAILED: 'SYNC_FAILED',
  UNKNOWN: 'UNKNOWN',
});

const MESSAGES_VI = {
  NO_API_KEY: 'Chưa nhập API key – mở Cài đặt để nhập.',
  INVALID_API_KEY: 'API key không đúng hoặc đã bị thu hồi – kiểm tra lại trong Cài đặt.',
  RATE_LIMITED: 'Gọi AI quá nhanh hoặc đã chạm giới hạn chi tiêu – đợi một lát rồi thử lại.',
  OVERLOADED: 'Máy chủ AI đang quá tải – thử lại sau ít phút.',
  NETWORK: 'Không kết nối được mạng – kiểm tra Internet rồi thử lại.',
  BAD_RESPONSE: 'AI trả kết quả không đúng định dạng – bấm "Giải thích lại bằng AI".',
  REFUSED: 'AI từ chối giải thích nội dung này.',
  NO_CAPTIONS: 'Video này không có phụ đề.',
  NOT_FOUND: 'Không tìm thấy dữ liệu.',
  SYNC_NOT_CONFIGURED: 'Chưa cấu hình đồng bộ – mở Cài đặt, nhập Supabase URL, anon key rồi đăng nhập.',
  SYNC_AUTH: 'Sai email/mật khẩu hoặc phiên đăng nhập đã hết hạn – đăng nhập lại trong Cài đặt.',
  SYNC_FAILED: 'Đồng bộ thất bại – kiểm tra mạng hoặc đã chạy file SQL tạo bảng trên Supabase chưa.',
  UNKNOWN: 'Có lỗi không xác định – thử lại hoặc tải lại trang.',
};

export class VocaError extends Error {
  /** @param {keyof typeof ERR} code @param {string} [detail] */
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'VocaError';
    this.code = code;
  }
}

/** Đổi lỗi bất kỳ thành `{ code, message }` an toàn để gửi qua message. Không bao giờ chứa API key. */
export function toPublicError(err) {
  const code = err instanceof VocaError ? err.code : ERR.UNKNOWN;
  return { code, message: MESSAGES_VI[code] ?? MESSAGES_VI.UNKNOWN };
}

export function messageVi(code) {
  return MESSAGES_VI[code] ?? MESSAGES_VI.UNKNOWN;
}

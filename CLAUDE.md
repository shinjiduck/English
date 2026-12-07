# VocaLearn – quy ước cho Claude Code

Yêu cầu gốc: BRD, PRD, SRS trong `d:\English` (mã BR-xx, F-xx, US-xx, FR-xx, NFR-xx, TC-xx). Kiến trúc: `docs/ARCHITECTURE.md`.

## Ràng buộc cứng (từ SRS)

- Chrome Manifest V3, **JavaScript thuần, không bước build**: không thêm bundler, TypeScript hay thư viện chạy trong extension. Gói npm chỉ dùng cho dev (lint, test).
- Chỉ service worker (`src/background/`) gọi API ngoài và ghi `chrome.storage`. Nơi khác gửi message qua `src/shared/messages.js`.
- API key: không log, không gửi cho content script, không đưa vào file xuất, chỉ gửi tới `api.anthropic.com` (NFR-04).
- Không gửi dữ liệu học hay lịch sử xem tới bên nào ngoài các API trong SRS – Giao diện bên ngoài (NFR-05).
- Code riêng cho một ngôn ngữ nằm trong `src/lang/<mã>/` (NFR-11).
- Giao diện và thông báo lỗi bằng tiếng Việt; lỗi mới thêm mã vào `src/shared/errors.js`.

## Cách làm

- Ghi mã yêu cầu (FR-xx) trong comment đầu hàm hoặc đầu file khi code một yêu cầu.
- Hàm logic thuần (không `chrome.*`, không DOM) đặt trong `src/shared/` hoặc `src/lang/` và viết test trong `tests/`.
- Trước khi báo xong: `npm run check` phải qua.
- Selector của YouTube để ở hằng `SELECTOR` đầu file trong `src/content/youtube/`.
- Model Claude mặc định `claude-haiku-5-5`, cấu hình trong `src/shared/constants.js`.
- Luật học flashcard chỉ nằm ở `src/shared/sm2.js`; extension và website đều dùng nó, đổi luật thì sửa đúng một chỗ và cập nhật `docs/STUDY_MODE.md`.
- Đồng bộ: mọi ghi dữ liệu học phải qua `store.js` để được đánh dấu `dirty`; đổi cấu trúc bảng thì thêm file migration mới trong `supabase/migrations/` (không sửa file cũ đã chạy).
- Website (`web/`) được dùng `@supabase/supabase-js` từ CDN; extension thì không (MV3 cấm code từ xa).

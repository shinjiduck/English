# VocaLearn

Extension Chrome giúp người Việt note từ, cụm và câu ngay khi xem YouTube, được Claude giải thích theo ngữ cảnh bằng tiếng Việt.
Căn cứ: BRD, PRD, SRS trong thư mục `d:\English`. Kiến trúc và bảng truy vết: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Công cụ

| Nhóm        | Công cụ                                                      | Dùng để                                                       | Bắt buộc?        |
| ----------- | ------------------------------------------------------------ | ------------------------------------------------------------- | ---------------- |
| Trình duyệt | Chrome hoặc Edge bản mới                                     | Chạy extension (Load unpacked), DevTools                      | Có               |
| Soạn code   | VS Code + ESLint, Prettier, EditorConfig, Error Lens         | Viết code; VS Code tự gợi ý cài khi mở thư mục                | Có               |
| Môi trường  | Node.js 22 LTS                                               | **Chỉ** để chạy test, lint, format. Extension không cần build | Có               |
| Quản lý mã  | Git + GitHub                                                 | Lưu lịch sử, portfolio                                        | Nên có           |
| AI          | Gemini API / OpenAI API                                      | Tùy chọn; dùng khi chọn Gemini hoặc OpenAI trong Cài đặt      |
| AI          | Claude Code                                                  | Lập trình cùng Claude theo FR trong SRS                       | Nên có           |
| Test        | `node:test` (có sẵn trong Node)                              | Unit test cho phần logic thuần và kho dữ liệu                 | Có               |
| Kiểm tra    | Chrome DevTools: Network, Performance, Application → Storage | NFR-02/03/04, xem dữ liệu đã lưu                              | Có               |
| Đám mây     | Supabase (gói Free): Postgres + Auth                         | Sao lưu, đồng bộ, website học flashcard                       | Nếu dùng đồng bộ |
| Hosting web | Vercel / Netlify / Cloudflare Pages (gói Free)               | Đưa website lên mạng; chạy thử trên máy bằng `npm run web`    | Tùy chọn         |

Thư viện npm (chỉ dùng khi phát triển, không đóng gói vào extension): `eslint`, `@eslint/js`, `globals`, `prettier`, `@types/chrome` (gợi ý code `chrome.*` trong VS Code).

**Không dùng:** framework UI, bundler, TypeScript, SDK Anthropic. SRS yêu cầu JavaScript thuần, không bước build, để cài bằng Load unpacked. Claude API được gọi bằng `fetch` trong service worker. Khi nào cần build (ví dụ để phát hành Chrome Web Store), có thể thêm Vite và chuyển sang `@anthropic-ai/sdk`.

## Bắt đầu

```bash
cd d:\English\vocalearn
npm install        # cài công cụ dev
npm run check      # lint + test
```

Cài extension:

1. Mở `chrome://extensions` (Edge: `edge://extensions`), bật **Developer mode**.
2. Bấm **Load unpacked**, chọn thư mục `d:\English\vocalearn`.
3. Bấm biểu tượng VocaLearn → **Cài đặt** → chọn nhà cung cấp (**Claude**, **Gemini** hoặc **OpenAI/ChatGPT**) → dán API key → **Kiểm tra**.
4. Chọn model tương ứng rồi mở một video YouTube tiếng Anh có phụ đề: khung lời thoại hiện bên phải video.

Sau mỗi lần sửa code: bấm nút tải lại (↻) của VocaLearn trong `chrome://extensions`, rồi tải lại tab YouTube.

### Học flashcard và đồng bộ

- Trên thẻ giải thích, bấm **＋ Thêm vào danh sách học** (phím **S**); trong Sổ từ có nút tương tự trên từng note và cho cả bài.
- Học: Popup → **Học flashcard**, hoặc phím tắt **Alt+Shift+L**. Luật học: [docs/STUDY_MODE.md](docs/STUDY_MODE.md).
- Sao lưu lên mây và học trên website: làm theo [supabase/README.md](supabase/README.md) (tạo project, chạy file SQL, dán URL + anon key vào `web/config.js` và Cài đặt extension).

## Lệnh

| Lệnh                 | Việc                                                |
| -------------------- | --------------------------------------------------- |
| `npm test`           | Chạy unit test                                      |
| `npm run test:watch` | Chạy lại test khi sửa file                          |
| `npm run lint`       | Kiểm tra lỗi code                                   |
| `npm run format`     | Định dạng toàn bộ code                              |
| `npm run check`      | Lint + test, chạy trước khi commit                  |
| `npm run web`        | Chạy website trên máy: <http://localhost:5173/web/> |

Thử giao diện flashcard với dữ liệu mẫu, không cần Supabase: `npm run web` rồi mở <http://localhost:5173/tests/ui/flashcard.html>.

## Gỡ lỗi

| Phần                                 | Cách mở console                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| Service worker (gọi AI, lưu dữ liệu) | `chrome://extensions` → VocaLearn → **service worker**                           |
| Content script (khung trên YouTube)  | DevTools của tab YouTube → Console, bật mức **Verbose** để xem log `[VocaLearn]` |
| Sổ từ, Cài đặt, Popup                | Chuột phải trên trang → Inspect                                                  |
| Dữ liệu đã lưu                       | DevTools của service worker → Application → Extension storage → Local            |

Log `console.debug` in thời gian hiện khung lời thoại (NFR-01) và thẻ giải thích (NFR-02).

## Cấu trúc thư mục

```
manifest.json                 Manifest V3: quyền, content script, trang
src/
  background/                 Service worker: nơi DUY NHẤT gọi API và ghi dữ liệu
    service-worker.js         Nhận message, gọi handler
    explain.js                cache -> Claude -> từ điển miễn phí
    claude-client.js          fetch Claude Messages API
    store.js                  chrome.storage.local: lessons, notes, cache, settings, đánh dấu chờ đồng bộ
    sync.js                   đồng bộ 2 chiều với Supabase (kéo theo rev, đẩy phần đã đổi)
    supabase-rest.js          gọi Supabase Auth + REST bằng fetch
    usage.js                  đếm token, chi phí theo tháng
  content/                    Chạy trong trang YouTube
    page-bridge.js            (MAIN world) đọc danh sách phụ đề của player
    loader.js                 nạp module ES cho content script
    youtube/main.js           điều phối Xem & Note
    youtube/transcript/       3 lớp lấy lời thoại: file phụ đề, bảng Transcript, CC
    youtube/panel.js|css      khung lời thoại (Shadow DOM)
    youtube/explain-card.js   thẻ giải thích
  lang/                       Language pack: thêm ngôn ngữ không sửa code lõi
    en/                       tách từ, câu lệnh AI, JSON schema, từ điển dự phòng
  pages/                      popup, options (Cài đặt), notebook (Sổ từ), review (Học flashcard)
  shared/                     hằng số, message, lỗi, cue, cache LRU, băm, TTS
    sm2.js                    chế độ học chuẩn: SM-2 + dựng phiên học (dùng chung với website)
    flashcard-ui.js|css       giao diện flashcard (dùng chung với website)
web/                          Website: đăng nhập, tổng quan, học, Sổ từ, sao lưu (Supabase)
supabase/                     File SQL tạo bảng + hướng dẫn cài
scripts/serve.mjs             server tĩnh để chạy website trên máy
tests/                        unit test (node:test) + giả lập chrome.storage và Supabase
  ui/flashcard.html           trang thử giao diện flashcard với dữ liệu mẫu
```

## Nghiệm thu Giai đoạn 1

Làm theo TC-01 đến TC-07 trong SRS. Unit test đã phủ phần logic của TC-05, TC-06 và NFR-04, NFR-08; phần giao diện trên YouTube phải test tay.

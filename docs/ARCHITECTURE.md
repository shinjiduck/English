# Kiến trúc VocaLearn – Giai đoạn 1

## Luồng chính

```
Trang YouTube                                   Extension                               Bên ngoài
┌──────────────────────────────┐   message    ┌──────────────────────────┐
│ page-bridge.js (MAIN world)  │              │ service-worker.js        │   fetch   ┌───────────────────┐
│  đọc captionTracks           │              │  ├ explain.js ───────────┼──────────▶│ Claude API        │
│        │ CustomEvent         │              │  │   cache → AI → free   │           ├───────────────────┤
│        ▼                     │  EXPLAIN     │  ├ store.js              ├──────────▶│ Free Dictionary   │
│ content/youtube/main.js ─────┼─────────────▶│  │   chrome.storage      │           │ MyMemory          │
│  ├ transcript/ (3 lớp)       │  NOTE_SAVE   │  └ usage.js              │           └───────────────────┘
│  ├ panel.js  (Shadow DOM)    │◀─────────────│                          │
│  └ explain-card.js           │  {ok,data}   └──────────▲───────────────┘
└──────────────────────────────┘                         │ message
                                         pages/notebook, options, popup
```

**Quy tắc:**

1. Chỉ service worker gọi API và ghi `chrome.storage`. Content script và các trang gửi message (`src/shared/messages.js`).
2. Content script không đọc được API key: service worker gọi `storage.local.setAccessLevel('TRUSTED_CONTEXTS')`, và `SETTINGS_GET` chỉ trả key đã che (NFR-04).
3. Service worker không giữ trạng thái trong biến; mọi thứ ghi vào storage (ràng buộc MV3).
4. Mọi thứ riêng của một ngôn ngữ nằm trong `src/lang/<mã>/` (NFR-11).
5. Phần phụ thuộc HTML của YouTube gom trong `content/youtube/transcript/` và `page-bridge.js`, có SELECTOR ở đầu file.

## Gọi Claude

| Mục               | Giá trị                                                                                                | Lý do                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Model mặc định    | `claude-haiku-5-5` ($0,10 / $0,50 mỗi triệu token vào/ra)                                              | SRS: mặc định Haiku; BO-06 dưới 100.000 đ/tháng                     |
| Định dạng kết quả | `output_config.format` = JSON Schema (`src/lang/en/schema.js`)                                         | FR-09: luôn nhận JSON đúng cấu trúc                                 |
| Effort            | `low`                                                                                                  | NFR-02: thẻ hiện dưới 3 giây                                        |
| `max_tokens`      | 2.000                                                                                                  | NFR-12: ~1.000 token nội dung, thêm chỗ cho phần suy nghĩ của model |
| Lỗi               | 401 → key sai; 429 → chậm lại; 5xx/529 → quá tải; `refusal`, JSON sai → thử lại 1 lần rồi dùng từ điển | FR-09, FR-10, NFR-06                                                |
| Header            | `anthropic-version: 2026-10-21`, `anthropic-dangerous-direct-browser-access: true`                     | Gọi trực tiếp từ trình duyệt bằng key của người dùng                |

Chi phí ước tính: một lần tra khoảng 600 token vào và 400–1.000 token ra, tức khoảng 0,0006 USD (khoảng 15 đ). 30 note/tuần (BO-03) chỉ tốn vài nghìn đồng mỗi tháng. Cần đo lại bằng số trong Cài đặt (FR-22).

## Truy vết yêu cầu → code

| FR                  | Nội dung                                                        | File                                                                                       |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| FR-01, FR-02        | Tìm và tải phụ đề, ghép câu                                     | `content/page-bridge.js`, `content/youtube/transcript/caption-track.js`, `shared/cues.js`  |
| FR-03               | Fallback bảng Transcript, CC                                    | `transcript/transcript-panel.js`, `transcript/cc-overlay.js`, `transcript/index.js`        |
| FR-04, FR-05        | Tô sáng, tự cuộn, bấm để tua, báo không có phụ đề               | `content/youtube/panel.js`, `main.js`                                                      |
| FR-06, FR-07        | Note từ/cụm/câu, dừng video, ghi ngữ cảnh                       | `panel.js`, `main.js` (`openCard`)                                                         |
| FR-08, FR-11        | Thẻ chờ, nút nghe                                               | `content/youtube/explain-card.js`, `shared/tts.js`                                         |
| FR-09, FR-10, FR-12 | AI, từ điển dự phòng, cache                                     | `background/explain.js`, `claude-client.js`, `lang/en/`, `shared/lru.js`, `shared/hash.js` |
| FR-13, FR-14        | Lưu (gộp trùng), gạch chân từ đã note                           | `background/store.js`, `panel.js` (`setSaved`)                                             |
| FR-15 – FR-18       | Sổ từ: lesson, tìm, lọc, sửa, xóa, giải thích lại, mở đúng giây | `pages/notebook/`                                                                          |
| FR-19               | Xuất/nhập JSON                                                  | `store.js` (`exportAll`, `importAll`), `pages/options/`                                    |
| FR-20 – FR-23       | API key, model, giọng, chi phí, bật/tắt                         | `pages/options/`, `pages/popup/`, `background/usage.js`                                    |
| FR-24 – FR-29       | Giai đoạn 2–4                                                   | Chưa làm; xem mục Mở rộng                                                                  |

## Việc còn lại trước khi nghiệm thu Giai đoạn 1

Khung đã chạy qua lint và unit test, nhưng **chưa được thử trên YouTube thật và chưa gọi Claude API thật**. Cần làm:

- [ ] Load unpacked, chạy TC-01 trên 10 video. Nếu lớp 1 (file phụ đề) trả rỗng, xem lớp 2 có bắt được không (TC-02).
- [ ] Chạy TC-04 với key thật: kiểm tra JSON trả về và thời gian dưới 3 giây.
- [ ] `cc-overlay.js`: phụ đề tự động hiện từng chữ, cần gộp cho gọn (TODO trong file).
- [ ] `panel.js`: gạch chân cả cụm và câu đã note, không chỉ từ (FR-14).
- [ ] `transcript-panel.js`: đóng bảng Transcript nếu extension tự mở.
- [ ] Biểu tượng extension (`icons/` + khai báo `icons` trong manifest).
- [ ] Đo NFR-03 bằng DevTools Performance khi video đang phát.

## Rủi ro kỹ thuật đã biết

| Rủi ro                                                                        | Cách khung xử lý                                                                     | Việc nên làm                                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| YouTube đổi player hoặc HTML                                                  | Ba lớp lấy lời thoại; selector gom ở đầu file                                        | Khi hỏng chỉ sửa file trong `transcript/`                                                  |
| Toàn bộ note nằm trong 1 khóa `notes` (theo SRS), mỗi lần lưu ghi lại cả khóa | Có quyền `unlimitedStorage`; test 5.000 note lưu dưới 1 giây                         | Nếu chậm, đổi `store.js` sang mỗi note một khóa (`note:<id>`); phần còn lại không phải sửa |
| Service worker bị tắt giữa chừng                                              | Không giữ trạng thái trong biến; ghi tuần tự qua hàng đợi                            | –                                                                                          |
| Lộ API key                                                                    | Key chỉ trong service worker, che khi hiển thị, không xuất ra file backup, không log | Đặt giới hạn chi tiêu trong Anthropic Console                                              |

## Mở rộng (Giai đoạn 2–4)

- **FR-24 (web bất kỳ):** thêm `content/web/`, xin quyền `<all_urls>` bằng `optional_host_permissions` để không bắt buộc ngay từ đầu.
- **FR-25 (gợi ý cụm):** message mới `SUGGEST_PHRASES` trong service worker, tái dùng `claude-client.js` với schema mới trong `lang/en/`.
- **FR-26 (flashcard):** đã làm, xem mục "Học flashcard và đồng bộ" bên dưới. Còn thiếu: xuất CSV/Anki.
- **FR-27, FR-28 (luyện nói):** `SpeechRecognition` cần quyền micro; chạy trong một trang extension.
- **FR-29 (tiếng Trung/Nhật):** thêm `lang/zh/` hoặc `lang/ja/` theo `lang/types.js`, tách từ bằng `Intl.Segmenter`, rồi đăng ký trong `lang/index.js`.

## Học flashcard và đồng bộ (đi trước một phần Giai đoạn 2)

```
Extension (chrome.storage)              Supabase (Postgres + Auth)            Website (web/)
┌───────────────────────────┐  kéo: rev > cursor  ┌─────────────────────┐  supabase-js  ┌────────────────────┐
│ store.js  notes, lessons  │◀────────────────────│ notes   (RLS)       │◀─────────────▶│ Tổng quan, Học,    │
│   dirty, tombstones       │────────────────────▶│ lessons (RLS)       │               │ Sổ từ, Sao lưu     │
│ sync.js  (alarms 30s/15') │  đẩy: upsert dirty  │ trigger vl_lww, rev │               └────────────────────┘
└───────────────────────────┘                     └─────────────────────┘
        ▲  sm2.js + flashcard-ui.js dùng chung cho trang Học của extension và website  ▲
```

| Thành phần                               | Vai trò                                                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/shared/sm2.js`                      | Chế độ học chuẩn: chấm SM-2, dựng phiên (đến hạn trước, thẻ mới giới hạn/ngày), `studyPatch`, `reviewPatch`. Mô tả cho người dùng: [STUDY_MODE.md](STUDY_MODE.md). |
| `src/shared/flashcard-ui.js`             | Giao diện flashcard, không biết dữ liệu nằm ở đâu: nhận `notes` và hàm `onRate`.                                                                                   |
| Note                                     | Thêm `study` (trong danh sách học), `studyAddedAt`, `srs` (trạng thái SM-2). `status` = `srs.status` (`new`/`learning`/`known`).                                   |
| `store.js`                               | Mỗi lần người dùng ghi thì đánh dấu `dirty`; xóa thì ghi `tombstones`. `applyRemote` gộp dữ liệu kéo về theo `updatedAt` và không đánh dấu dirty.                  |
| `sync.js`                                | Kéo các dòng có `rev` lớn hơn con trỏ → `applyRemote` → đẩy dirty/tombstones → xóa đánh dấu. Tự chạy 30 giây sau mỗi thay đổi và 15 phút một lần.                  |
| `supabase/migrations/0001_vocalearn.sql` | Bảng `notes`, `lessons`; RLS theo `auth.uid()`; trigger bỏ qua bản cũ hơn và tăng `rev`. Đã chạy thử trên PostgreSQL 16.                                           |
| `web/`                                   | Trang tĩnh, dùng `@supabase/supabase-js` từ CDN (website được nạp code ngoài, extension thì không). Import `src/shared/` nên deploy cả thư mục.                    |

**Giới hạn đã biết:**

- Xung đột tính theo cả note. Nếu cùng lúc sửa nghĩa trên máy A và chấm thẻ trên máy B, bản ghi sau cùng thắng và thay đổi kia mất. Với một người dùng thì hiếm gặp.
- Con trỏ `rev` có thể bỏ sót một dòng nếu hai thiết bị ghi cùng lúc và giao dịch có `rev` nhỏ hơn được commit muộn hơn. Lần thay đổi tiếp theo của dòng đó sẽ kéo lại. Nếu cần chắc chắn tuyệt đối thì thêm "kéo lại 5 phút gần nhất" mỗi lần đồng bộ.
- Số thẻ mới mỗi ngày lưu riêng: trong Cài đặt extension và trong `localStorage` của website, không đồng bộ giữa hai nơi.

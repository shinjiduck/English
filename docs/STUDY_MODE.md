# Chế độ học chuẩn của VocaLearn

Một luật học duy nhất, dùng chung cho trang **Học** trong extension và trên website (code: `src/shared/sm2.js`, giao diện: `src/shared/flashcard-ui.js`). Học ở đâu thì tiến độ cũng như nhau và được đồng bộ qua Supabase.

## 1. Vào danh sách học

Một note chỉ thành flashcard khi nằm trong **danh sách học**:

| Ở đâu                       | Cách thêm                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Thẻ giải thích trên YouTube | **＋ Thêm vào danh sách học** (phím **S**). Nút **Chỉ lưu** thì lưu vào Sổ từ mà không học.                         |
| Sổ từ (extension, website)  | Nút **＋ Thêm vào danh sách học** trên từng note, hoặc **＋ Thêm N note vào danh sách học** cho cả bài/kết quả lọc. |

Bỏ khỏi danh sách học không xóa tiến độ: thêm lại thì học tiếp từ chỗ cũ.

## 2. Phiên học mỗi ngày

Thứ tự cố định:

1. **Thẻ đến hạn ôn**: thẻ có hạn sớm nhất ra trước, tối đa 200 thẻ/ngày.
2. **Thẻ mới**: thẻ được thêm vào danh sách học sớm nhất ra trước, tối đa **20 thẻ mới/ngày** (đổi trong Cài đặt). Thẻ mới đã học trong ngày được trừ vào giới hạn này.
3. Thẻ bấm **Quên** quay lại cuối phiên để học lại ngay trong hôm đó.

Ngày mới bắt đầu lúc 0 giờ theo giờ máy.

## 3. Mặt thẻ

| Loại    | Mặt trước                                 | Mặt sau                                                                                                                              |
| ------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Từ, Cụm | Từ/cụm + nút 🔊 + câu gốc có tô đậm từ đó | Nghĩa theo ngữ cảnh, nghĩa phổ biến, IPA + cách đọc kiểu Việt, dịch câu gốc, 2 ví dụ, ghi chú của bạn, link nghe lại đúng đoạn video |
| Câu     | Câu + nút 🔊                              | Bản dịch, giải thích cấu trúc, tình huống dùng, link video                                                                           |

Hãy tự trả lời (nói to nghĩa hoặc đặt một câu với từ đó) **trước khi** lật thẻ.

## 4. Chấm điểm (SM-2)

| Nút      | Phím | Khi nào bấm              | Lần ôn tiếp                                           |
| -------- | ---- | ------------------------ | ----------------------------------------------------- |
| **Quên** | 1    | Không nhớ hoặc nhớ sai   | Sau 10 phút (học lại trong phiên); độ dễ giảm 0,2     |
| **Khó**  | 2    | Nhớ nhưng phải nghĩ lâu  | Lần 1: 1 ngày · lần 2: 6 ngày · sau đó × độ dễ × 0,8  |
| **Nhớ**  | 3    | Nhớ đúng, bình thường    | Lần 1: 1 ngày · lần 2: 6 ngày · sau đó × độ dễ        |
| **Dễ**   | 4    | Nhớ ngay, không cần nghĩ | Lần 1: 4 ngày · lần 2: 10 ngày · sau đó × độ dễ × 1,3 |

- **Độ dễ** bắt đầu ở 2,5, không xuống dưới 1,3; Khó làm giảm, Dễ làm tăng.
- Khoảng ôn của từng nút hiện ngay dưới nút trước khi bấm.
- Phím tắt: **Space/Enter** lật thẻ, **1–4** chấm, **Esc** thoát.

## 5. Trạng thái của note

| Trạng thái            | Nghĩa                                                        |
| --------------------- | ------------------------------------------------------------ |
| `new` – Thẻ mới       | Trong danh sách học, chưa học lần nào                        |
| `learning` – Đang học | Đã học, khoảng ôn dưới 21 ngày                               |
| `known` – Đã thuộc    | Khoảng ôn từ 21 ngày trở lên. Vẫn tiếp tục được ôn theo lịch |

Sổ từ lọc được theo **Đang học / Chưa học / Đã thuộc**. Trang Tổng quan trên website đếm số thẻ cần ôn, thẻ mới, từ đang học và từ đã thuộc.

## 6. Thói quen gợi ý (mục tiêu BRD)

- Mỗi tuần note từ 30 từ/cụm/câu trở lên (BO-03) và đưa vào danh sách học.
- Học hết phiên mỗi ngày (thường 5–15 phút). BO-04 đo tỷ lệ note được ôn ít nhất một lần trong 7 ngày.
- Từ đã thuộc thì dùng lại khi luyện nói (Giai đoạn 3).

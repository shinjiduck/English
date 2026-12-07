# Cài đặt Supabase cho VocaLearn

Supabase giữ bản sao Sổ từ và tiến độ học trên mây. Extension tự đồng bộ vào đó, website đọc/ghi cùng dữ liệu.
Gói Free của Supabase đủ cho một người dùng.

## 1. Tạo project

1. Vào <https://supabase.com> → **New project**. Đặt tên (ví dụ `vocalearn`), chọn region gần Việt Nam (Singapore), đặt mật khẩu database.
2. Đợi project khởi tạo xong (khoảng 1–2 phút).

## 2. Tạo bảng

1. Mở **SQL Editor** → **New query**.
2. Dán toàn bộ nội dung [migrations/0001_vocalearn.sql](migrations/0001_vocalearn.sql) → **Run**.
3. Vào **Table Editor**: thấy 2 bảng `notes` và `lessons`, cả hai có biểu tượng khóa (RLS đang bật).

## 3. Bật đăng nhập email

1. **Authentication → Sign In / Providers → Email**: bật **Enable Email provider**.
2. Dùng một mình thì có thể tắt **Confirm email** để tạo tài khoản xong là đăng nhập được ngay. Nếu bật, xem bước 5.

## 4. Lấy URL và anon key

**Project Settings → API** (hoặc **Data API**):

| Mục                                      | Dán vào                                                             |
| ---------------------------------------- | ------------------------------------------------------------------- |
| Project URL (`https://xxxx.supabase.co`) | `web/config.js` → `SUPABASE_URL`; Cài đặt extension → Supabase URL  |
| `anon` `public` key                      | `web/config.js` → `SUPABASE_ANON_KEY`; Cài đặt extension → Anon key |

> **Không bao giờ** dùng `service_role` key ở extension hay website: key đó bỏ qua mọi quyền bảo vệ.
> Anon key công khai được vì mỗi người chỉ đọc/ghi được dữ liệu của mình (Row Level Security).

## 5. Đưa website lên mạng (tùy chọn)

Website là trang tĩnh, nhưng import code dùng chung từ `src/shared/`, nên phải đưa **cả thư mục `vocalearn`** lên và mở đường dẫn `/web/`.

- **Vercel / Netlify / Cloudflare Pages**: tạo project từ repo GitHub, _Build command_ để trống, _Output directory_ là thư mục gốc. Địa chỉ website là `https://<tên>.vercel.app/web/`.
- Nếu bật **Confirm email**: vào **Authentication → URL Configuration**, đặt **Site URL** là địa chỉ website ở trên để link xác nhận mở đúng trang.

Chạy thử trên máy: `npm run web` → mở <http://localhost:5173/web/>.

## 6. Kết nối extension

1. Mở **Cài đặt** của extension → mục **Đồng bộ đám mây**.
2. Dán Supabase URL, anon key (và địa chỉ website nếu có) → **Lưu cấu hình**.
3. Tạo tài khoản trên website (hoặc trong Supabase → Authentication → Add user).
4. Nhập email, mật khẩu → **Đăng nhập và đồng bộ**. Lần đầu, toàn bộ Sổ từ trên máy được đẩy lên.

Sau đó extension tự đồng bộ 30 giây sau mỗi thay đổi và 15 phút một lần. Bấm **Đồng bộ ngay** để đồng bộ tức thì.

## Cấu trúc dữ liệu

| Bảng      | Khóa                | Nội dung                                                                                                                                                            |
| --------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notes`   | `id`                | Một note (từ/cụm/câu). `data` chứa toàn bộ note như trong extension, gồm cả `srs` (tiến độ flashcard). `study`, `due_at`, `deleted` tách ra cột riêng để lọc nhanh. |
| `lessons` | `user_id, video_id` | Thông tin video: tiêu đề, kênh, ngôn ngữ, lần xem gần nhất.                                                                                                         |

Quy tắc chung của cả hai bảng:

- `updated_at` (mili giây, do máy ghi) quyết định bản nào thắng; trigger `vl_lww` bỏ qua bản cũ hơn.
- `rev` tăng mỗi lần một dòng đổi; extension chỉ kéo các dòng có `rev` lớn hơn lần trước.
- Xóa note = đặt `deleted = true` để máy khác cũng xóa theo.

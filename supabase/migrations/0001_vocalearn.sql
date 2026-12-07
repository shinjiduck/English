-- VocaLearn: bảng sao lưu + đồng bộ Sổ từ và tiến độ học flashcard.
-- Chạy một lần trong Supabase Dashboard -> SQL Editor (hoặc `supabase db push`).
--
-- Nguyên tắc:
--   * Mỗi người chỉ đọc/ghi dữ liệu của mình (Row Level Security theo auth.uid()).
--   * `updated_at` (ms, do máy khách ghi) quyết định bản nào thắng: bản cũ hơn bị bỏ qua (trigger vl_lww).
--   * `rev` tăng dần mỗi lần một dòng thay đổi; máy khách kéo "mọi dòng có rev > con trỏ của tôi".
--   * Xóa note = đánh dấu deleted = true để các máy khác cũng xóa theo.

create sequence if not exists public.vl_rev_seq;

-- ---------- Bài học (mỗi video một dòng) ----------
create table if not exists public.lessons (
  user_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  video_id   text   not null,
  data       jsonb  not null default '{}'::jsonb,   -- { videoId, title, channel, lang, lastWatchedAt, updatedAt }
  updated_at bigint not null,
  rev        bigint not null default nextval('public.vl_rev_seq'),
  primary key (user_id, video_id)
);

-- ---------- Note (từ / cụm / câu) + trạng thái flashcard ----------
create table if not exists public.notes (
  id         uuid    primary key,
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  video_id   text,
  type       text    check (type in ('word', 'phrase', 'sentence')),
  text       text,
  study      boolean not null default false,          -- nằm trong danh sách học
  due_at     bigint,                                  -- hạn ôn (ms), lấy từ data.srs.dueAt
  deleted    boolean not null default false,
  data       jsonb   not null default '{}'::jsonb,    -- toàn bộ note như trong extension
  updated_at bigint  not null,
  rev        bigint  not null default nextval('public.vl_rev_seq')
);

create index if not exists notes_user_rev_idx   on public.notes (user_id, rev);
create index if not exists notes_user_due_idx   on public.notes (user_id, study, due_at) where not deleted;
create index if not exists lessons_user_rev_idx on public.lessons (user_id, rev);

-- ---------- Bản mới hơn thắng + tăng rev ----------
create or replace function public.vl_lww() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at <= old.updated_at then
      return null;                 -- bỏ qua bản cũ hơn hoặc trùng
    end if;
    new.user_id := old.user_id;    -- không cho đổi chủ
  end if;
  new.rev := nextval('public.vl_rev_seq');
  return new;
end;
$$;

drop trigger if exists notes_lww on public.notes;
create trigger notes_lww before insert or update on public.notes
  for each row execute function public.vl_lww();

drop trigger if exists lessons_lww on public.lessons;
create trigger lessons_lww before insert or update on public.lessons
  for each row execute function public.vl_lww();

-- ---------- Row Level Security ----------
alter table public.notes   enable row level security;
alter table public.lessons enable row level security;

drop policy if exists "notes: chủ sở hữu" on public.notes;
create policy "notes: chủ sở hữu" on public.notes
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "lessons: chủ sở hữu" on public.lessons;
create policy "lessons: chủ sở hữu" on public.lessons
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant usage on sequence public.vl_rev_seq to authenticated;
grant select, insert, update, delete on public.notes, public.lessons to authenticated;

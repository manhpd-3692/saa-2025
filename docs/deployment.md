# Deploy SAA 2025: Supabase Cloud + Fly.io + Vercel

Ba phần chạy ở ba nơi:

| Phần | Nơi chạy | Ví dụ địa chỉ |
|---|---|---|
| Postgres, Auth (Google), Storage | Supabase Cloud | `https://<ref>.supabase.co` |
| Go API (`backend/`) | Fly.io, vùng Singapore | `https://saa-2025-api.fly.dev` |
| Next.js (repo gốc) | Vercel | `https://saa-2025.vercel.app` |

Chỉ tài khoản Google `@sun-asterisk.com` đăng nhập được (`backend/internal/auth/auth_context.go`).
Người ngoài công ty mở link chỉ thấy trang đăng nhập.

Không commit key, mật khẩu hay connection string nào. Mọi giá trị bí mật chỉ nhập vào
dashboard Supabase, `fly secrets set` và phần Environment Variables của Vercel.

## 0. Chuẩn bị

- Tài khoản: Supabase, Fly.io, Vercel, Google Cloud Console (tự đăng ký và đăng nhập).
- CLI: `supabase` (đã có trong WSL), `flyctl` (`curl -L https://fly.io/install.sh | sh` trong WSL,
  hoặc `iwr https://fly.io/install.ps1 -useb | iex` trên Windows), tuỳ chọn `vercel`.
- Thứ tự: mục 1 (Supabase, trừ bước 1.7) → mục 2 (Fly, cần URL Supabase) → mục 3 (Vercel,
  cần URL Fly) → mục 4 (Google OAuth, cần URL Supabase và Vercel) → bước 1.7 → mục 5.

## 1. Supabase Cloud

1. Tạo project mới, region **Southeast Asia (Singapore)**. Ghi lại project ref và mật khẩu DB.
2. Settings → JWT Keys: khoá đang dùng phải là **ECC (P-256)**. Go chỉ chấp nhận token ES256
   kiểm qua JWKS. Nếu project còn dùng khoá HS256 (legacy), tạo khoá ECC và chuyển sang nó.
3. Đẩy schema và dữ liệu đơn vị (`supabase/seed.sql`), chạy trong WSL từ thư mục repo:

   ```bash
   supabase login
   supabase link --project-ref <ref>
   supabase db push --include-seed
   ```

4. SQL Editor — cho role `saa_api` đăng nhập (migration tạo role ở dạng NOLOGIN). Dùng mật khẩu
   ngẫu nhiên từ 16 ký tự, không dùng lại mật khẩu DB chính:

   ```sql
   alter role saa_api with login password '<mật-khẩu-saa_api>';
   ```

5. SQL Editor — tạo bucket ảnh kudo (`config.toml` chỉ áp dụng cho stack local):

   ```sql
   insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
   values ('kudo-images', 'kudo-images', false, 5242880,
           array['image/jpeg', 'image/png', 'image/webp'])
   on conflict (id) do nothing;
   ```

6. SQL Editor — tạo dòng sự kiện. Thay giờ thật (giờ Việt Nam, `+07`):

   ```sql
   insert into public.events (name, start_at, ceremony_at, venue, livestream_note)
   values ('Sun* Annual Awards 2025',
           '2026-12-01 09:00+07', '2026-12-20 18:00+07',
           '<địa điểm>', '<ghi chú livestream>');
   ```

   `start_at` ở tương lai thì trang Countdown hiện; đã qua thì site mở.
   Không chạy `backend/cmd/seed` lên cloud: nó chỉ nhận DB loopback và xoá dữ liệu.

7. **Làm sau mục 4.** Authentication → Providers → Google: bật, nhập Client ID và Client
   Secret tạo ở mục 4. Tắt Email provider.
8. Ghi lại để dùng ở các bước sau:
   - Project URL `https://<ref>.supabase.co`
   - Publishable key (`sb_publishable_…`) — dùng cho Next.js
   - Secret key (`sb_secret_…`) — chỉ dùng cho Go
   - Connection string **Session pooler** (Connect → Session pooler, cổng 5432). Đổi user thành
     `saa_api.<ref>` và mật khẩu thành mật khẩu ở bước 4.
     Không dùng Transaction pooler (cổng 6543): pgx dùng prepared statement, không chạy qua nó.

## 2. Go API trên Fly.io

Chạy trong thư mục `backend/`:

```bash
fly auth login
fly apps create saa-2025-api        # tên khác thì sửa `app` trong backend/fly.toml
fly secrets set \
  DATABASE_URL='postgres://saa_api.<ref>:<mật-khẩu-saa_api>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require' \
  SUPABASE_URL='https://<ref>.supabase.co' \
  SUPABASE_SERVICE_KEY='<sb_secret_…>' \
  ADMIN_EMAILS='<email-admin>@sun-asterisk.com' \
  FRONTEND_ORIGINS='https://saa-2025.vercel.app'
fly deploy
curl https://saa-2025-api.fly.dev/healthz
```

Lấy chính xác host pooler từ dashboard Supabase, đừng chép host ví dụ ở trên.
`FRONTEND_ORIGINS` tạm điền URL Vercel dự kiến, có URL thật thì sửa lại ở bước 5.

Máy luôn chạy một bản (`min_machines_running = 1`) để trang Countdown không bị bỏ qua khi
máy khởi động nguội; Fly tính phí cho máy đó.

Dọn ảnh bỏ dở (không có lịch chạy tự động; chạy tay khi cần). Image là distroless, không có
shell, nên chỉ chạy được kiểu `-C`. Lệnh này **chưa được thử**: lần deploy đầu hãy chạy với
`-dry-run`; nếu báo thiếu `DATABASE_URL` thì phiên SSH không nhận secrets, ghi lại vào đây.

```bash
fly ssh console -C "/usr/local/bin/purge-uploads -dry-run"
```

## 3. Next.js trên Vercel

1. Vercel → Add New Project → import repo GitHub. Framework tự nhận Next.js, giữ lệnh build mặc định.
2. Environment Variables (Production):

   | Tên | Giá trị |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |
   | `NEXT_PUBLIC_API_BASE_URL` | `https://saa-2025-api.fly.dev` |
   | `API_BASE_URL` | `https://saa-2025-api.fly.dev` |

   Không đưa secret key hay connection string vào Vercel.
3. Deploy. Biến `NEXT_PUBLIC_*` được gắn lúc build: đổi giá trị thì phải deploy lại.

## 4. Google OAuth

Google Cloud Console → APIs & Services:

1. OAuth consent screen: User type **Internal** nếu project thuộc Workspace `sun-asterisk.com`
   (chỉ người trong công ty đăng nhập được), không thì External.
2. Credentials → Create OAuth client ID → Web application:
   - Authorized JavaScript origins: `https://saa-2025.vercel.app`
   - Authorized redirect URIs: `https://<ref>.supabase.co/auth/v1/callback`
3. Dán Client ID và Secret vào Supabase (bước 1.7).

## 5. Nối các URL lại với nhau

1. Supabase → Authentication → URL Configuration:
   - Site URL: `https://saa-2025.vercel.app`
   - Redirect URLs: `https://saa-2025.vercel.app/auth/callback`
2. Nếu URL Vercel khác URL dự kiến:
   `fly secrets set FRONTEND_ORIGINS='https://<url-vercel-thật>'` (Fly tự khởi động lại máy).
3. Gắn domain riêng (tuỳ chọn): thêm ở Vercel, rồi lặp lại bước 4.2, 5.1 và 5.2 với domain đó.

## 6. Kiểm tra sau deploy

- `https://saa-2025-api.fly.dev/healthz` trả 200.
- Mở URL Vercel → đăng nhập bằng tài khoản `@sun-asterisk.com` → vào được Homepage
  (hoặc Countdown nếu `start_at` còn ở tương lai).
- Tài khoản ngoài công ty → dừng ở thông báo `domain_not_allowed`.
- Email trong `ADMIN_EMAILS` → thấy menu Admin.
- **Bắt buộc:** gửi một kudo có ảnh → ảnh hiện được. Go gửi secret key trong header
  `Authorization: Bearer`; chưa xác nhận được Supabase Cloud chấp nhận cách này. Nếu upload
  lỗi 401/403, đó là chỗ cần sửa.
- Lỗi CORS trong console trình duyệt → `FRONTEND_ORIGINS` sai. Lỗi 401 mọi request → khoá JWT
  chưa phải ECC hoặc `SUPABASE_URL` sai.

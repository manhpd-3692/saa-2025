# Tổng kết lượt chạy tự động SAA 2025 (P1 → P14)

Ngày: 2026-11-28 → 2026-11-29 · Nhánh: `feat/saa-screens` (đã push) · PR: https://github.com/manhpd-3692/saa-2025/pull/1 (`feat/saa-screens` → `main`, mergeable)

## Kết quả chung

- **80/80 màn PASS, không màn nào BLOCKED.** 39 màn qua ngay lần đầu, 41 màn qua sau 1–2 vòng sửa (tổng 44 vòng). Không màn nào phải chuyển lên agent bậc mạnh hơn.
- Mỗi màn đi đủ vòng: implementer → tester (Playwright 1440×1024, so ảnh Figma, chạy hết mã AC, soi console / 5xx / log) → sửa nếu trượt → reviewer (0 critical, sửa hết warning, xem lại) → commit + push. Cuối mỗi phase: delivery-tracker, doc-writer, evidence gate hard SEALED, commit `docs(plan): phase N complete`.
- P3–P5 do session "SAA 2025: làm màn Phase 3–5" làm (chi tiết: `reports/run-summary-p3-p5.md`); P1–P2 và P6–P14 do session này.
- Đăng nhập khi kiểm dùng phiên test chỉ chạy local (`npm run e2e:session`), không dùng Google.
- Màn 40 và 41 ghi 1 vòng nhưng không sửa code: vòng 1 trượt vì Figma vẽ khác spec, tôi giữ cách làm theo spec (FR-206, D012 đứng trên Figma) và ghi chỗ lệch thành việc thiết kế còn mở.

## Kiểm tra cuối trên code cuối (`evidence/final-run/`)

| Bước | Kết quả |
|---|---|
| `gofmt -l`, `go vet ./...` | 0 file lệch, exit 0 |
| `go test ./...` | exit 0 (14 package) |
| `go test -tags integration ./...` | exit 0 |
| `npm run typecheck`, `npm run lint` | exit 0 |
| `npm test` (vitest) | 446/446 |
| `npm run build` | exit 0 |
| `npx playwright test --workers=1` | 202/202, gồm 8 spec kiểm thu trong `e2e/checklist/` |
| `go test -race` | **không chạy được**: cần cgo, WSL không có gcc |

## Commit theo phase

| Phase | Nội dung | Commit code | Commit docs |
|---|---|---|---|
| P1 | Nền tảng Next.js, Go API, schema Supabase | `1ecb8cb` | — |
| P2 | Đường rủi ro end-to-end | `bb599fd` | — |
| P3 | Login, VN/EN, 403/404, header/footer, FAB | `01b620e` | `2e4571a` |
| P4 | Cổng chờ ra mắt, Countdown Prelaunch | `ed625fa` | `e47366e` |
| P5 | Homepage, Hệ thống giải, Tiêu chuẩn cộng đồng | `0e5bd13` | `b4bad0a` |
| P6 | Viết / sửa / gửi Kudos | `7a31bbd` | `440e059` |
| P7 | Bảng Kudos, chi tiết kudo | `2f44032` | `fd141ca` |
| P8 | Tim, huy hiệu, Thể lệ, Secret Box | `a9f3c68` | `d62b8f3` |
| P9 | Hồ sơ | `8073e25` | `8c4aa6a` |
| P10 | Thông báo | `6ea9069` | `19209bd` |
| P11 | Admin tổng quan, người dùng | `7e263ad` | `b9a44af` |
| P12 | Admin kiểm duyệt, cảnh báo spam | `a0d30a9` | `4fdd25f` |
| P13 | Admin cài đặt chiến dịch | `ef72dbf` | `cf11ce6` |
| P14 | E2E kiểm thu, hiệu năng, giao diện 1280 px, tài liệu | `08415a1` | `34fb5dc` |

## Trạng thái từng màn

Báo cáo kiểm từng màn: `reports/verify-<màn>.md`; ảnh: `evidence/screens/<màn>/`.

| # | Màn | Phase | Kết quả | Số vòng sửa | Commit |
|---|---|---|---|---|---|
| 1 | U1 Login | P3 | PASS | 0 | `01b620e` |
| 2 | Dropdown-ngôn ngữ | P3 | PASS | 0 | `01b620e` |
| 3 | U11 Error 403 | P3 | PASS | 2 | `01b620e` |
| 4 | U12 Error 404 | P3 | PASS | 2 | `01b620e` |
| 5 | Dropdown-profile | P3 | PASS | 0 | `01b620e` |
| 6 | Dropdown-profile Admin | P3 | PASS | 1 | `01b620e` |
| 7 | Floating Action Button (đóng) | P3 | PASS | 1 | `01b620e` |
| 8 | Floating Action Button (mở) | P3 | PASS | 2 | `01b620e` |
| 9 | U2 Countdown - Prelaunch | P4 | PASS | 1 | `ed625fa` |
| 10 | U3 Homepage SAA | P5 | PASS | 1 | `0e5bd13` |
| 11 | U4 Hệ thống giải | P5 | PASS | 1 | `0e5bd13` |
| 12 | U10 Tiêu chuẩn cộng đồng | P5 | PASS | 0 | `0e5bd13` |
| 13 | U6 Viết Kudo | P6 | PASS | 1 | `7a31bbd` |
| 14 | Gửi lời chúc Kudos (biến thể 1) | P6 | PASS | 1 | `7a31bbd` |
| 15 | Gửi lời chúc Kudos (biến thể 2) | P6 | PASS | 1 | `7a31bbd` |
| 16 | Viết KUDO - lỗi chưa điền đủ | P6 | PASS | 0 | `7a31bbd` |
| 17 | Dropdown list người nhận | P6 | PASS | 0 | `7a31bbd` |
| 18 | Dropdown list hashtag | P6 | PASS | 0 | `7a31bbd` |
| 19 | Addlink Box | P6 | PASS | 1 | `7a31bbd` |
| 20 | Ẩn danh | P6 | PASS | 0 | `7a31bbd` |
| 21 | Màn sửa bài viết - edit mode | P6 | PASS | 1 | `7a31bbd` |
| 22 | U5 Sun* Kudos - Live board | P7 | PASS | 0 | `2f44032` |
| 23 | U7 View Kudo | P7 | PASS | 1 | `2f44032` |
| 24 | Dropdown Hashtag filter | P7 | PASS | 0 | `2f44032` |
| 25 | Dropdown Phòng ban | P7 | PASS | 0 | `2f44032` |
| 26 | Hover Avatar info user | P7 | PASS | 0 | `2f44032` |
| 27 | Infor - HoverAvatar | P7 | PASS | 0 | `2f44032` |
| 28 | Hashtag group | P7 | PASS | 1 | `2f44032` |
| 29 | KUDO card (component) | P7 | PASS | 1 | `2f44032` |
| 30 | Hover campaign (x2 heart) | P8 | PASS | 1 | `a9f3c68` |
| 31 | Thể lệ UPDATE (rules panel) | P8 | PASS | 1 | `a9f3c68` |
| 32 | Hover danh hiệu New Hero | P8 | PASS | 0 | `a9f3c68` |
| 33 | Hover danh hiệu Rising Hero | P8 | PASS | 0 | `a9f3c68` |
| 34 | Hover danh hiệu Super Hero | P8 | PASS | 0 | `a9f3c68` |
| 35 | Hover danh hiệu Legend Hero | P8 | PASS | 0 | `a9f3c68` |
| 36 | Open secret box - chưa mở (1) | P8 | PASS | 0 | `a9f3c68` |
| 37 | Open secret box - chưa mở (2) | P8 | PASS | 0 | `a9f3c68` |
| 38 | Open secret box - action bấm mở (1) | P8 | PASS | 0 | `a9f3c68` |
| 39 | Open secret box - action bấm mở (2) | P8 | PASS | 0 | `a9f3c68` |
| 40 | Open Giftbox - kết quả (1) | P8 | PASS | 1 | `a9f3c68` |
| 41 | Open Giftbox - kết quả (2) | P8 | PASS | 1 | `a9f3c68` |
| 42 | Open Giftbox - kết quả (3) | P8 | PASS | 0 | `a9f3c68` |
| 43 | Open secret box - Standby (1/8) | P8 | PASS | 0 | `a9f3c68` |
| 44 | Open secret box - Standby (2/8) | P8 | PASS | 0 | `a9f3c68` |
| 45 | Open secret box - Standby (3/8) | P8 | PASS | 0 | `a9f3c68` |
| 46 | Open secret box - Standby (4/8) | P8 | PASS | 0 | `a9f3c68` |
| 47 | Open secret box - Standby (5/8) | P8 | PASS | 0 | `a9f3c68` |
| 48 | Open secret box - Standby (6/8) | P8 | PASS | 0 | `a9f3c68` |
| 49 | Open secret box - Standby (7/8) | P8 | PASS | 0 | `a9f3c68` |
| 50 | Open secret box - Standby (8/8) | P8 | PASS | 0 | `a9f3c68` |
| 51 | U8 Profile bản thân | P9 | PASS | 0 | `8073e25` |
| 52 | U9 Profile người khác | P9 | PASS | 1 | `8073e25` |
| 53 | Dropdown-filter đã nhận/gửi | P9 | PASS | 0 | `8073e25` |
| 54 | Tất cả thông báo (panel) | P10 | PASS | 1 | `6ea9069` |
| 55 | View thông báo (chi tiết) | P10 | PASS | 0 | `6ea9069` |
| 56 | A1 Admin - Overview | P11 | PASS | 1 | `7e263ad` |
| 57 | A4 Admin - User | P11 | PASS | 1 | `7e263ad` |
| 58 | Dropdown search user admin | P11 | PASS | 1 | `7e263ad` |
| 59 | Dropdown list phòng ban | P11 | PASS | 1 | `7e263ad` |
| 60 | Dropdown level | P11 | PASS | 1 | `7e263ad` |
| 61 | Dropdown Role | P11 | PASS | 1 | `7e263ad` |
| 62 | A2 Admin - Review content | P12 | PASS | 0 | `a0d30a9` |
| 63 | A3 Admin - Review content - Search | P12 | PASS | 0 | `a0d30a9` |
| 64 | Action - Spam | P12 | PASS | 0 | `a0d30a9` |
| 65 | Action - Public | P12 | PASS | 0 | `a0d30a9` |
| 66 | C_Filter | P12 | PASS | 0 | `a0d30a9` |
| 67 | Dropdown list người đã gửi | P12 | PASS | 1 | `a0d30a9` |
| 68 | Dropdown list người nhận | P12 | PASS | 1 | `a0d30a9` |
| 69 | Dropdown list status | P12 | PASS | 1 | `a0d30a9` |
| 70 | KUDO spam | P12 | PASS | 0 | `a0d30a9` |
| 71 | Alert Overlay (KUDO spam) | P12 | PASS | 1 | `a0d30a9` |
| 72 | A5 Admin - Setting | P13 | PASS | 1 | `ef72dbf` |
| 73 | A6 add new Campaign | P13 | PASS | 1 | `ef72dbf` |
| 74 | A7 add Campaign (đã điền) | P13 | PASS | 1 | `ef72dbf` |
| 75 | A8 Edit Campaign | P13 | PASS | 1 | `ef72dbf` |
| 76 | Popup delete campaign | P13 | PASS | 1 | `ef72dbf` |
| 77 | Action - Campaign | P13 | PASS | 1 | `ef72dbf` |
| 78 | date picker | P13 | PASS | 1 | `ef72dbf` |
| 79 | pick date | P13 | PASS | 1 | `ef72dbf` |
| 80 | Dropdown chọn thời gian | P13 | PASS | 1 | `ef72dbf` |

## Việc còn mở

### Cần người kiểm tay
- **Đăng nhập / đăng xuất Google OAuth thật** với tài khoản công ty, và một tài khoản ngoài công ty phải dừng ở `domain_not_allowed` (F002 SC-001, SC-007, FR-102, FR-604). Toàn bộ E2E dùng phiên test local.

### Cần bạn quyết hoặc cung cấp
- `start_at` / `ceremony_at` thật của production; thông tin địa điểm, livestream hiện là dữ liệu seed.
- Ảnh export Figma độ phân giải đầy đủ (logo, key visual, artwork giải, icon Secret Box). Hiện là ảnh cắt từ PNG tham chiếu, vì MoMorph báo Unauthorized nên không lấy được dữ liệu thiết kế.
- Chốt câu chữ: phần lớn bản tiếng Anh là nháp (D012); bản tiếng Việt của trang admin và chiến dịch; chữ 403 trùng 404 trong thiết kế.
- Hạn mức 20 ảnh đang chờ / 24 giờ (`backend/internal/upload/upload_handler.go`) chưa có trong spec: ghi vào spec, hoặc xoá ảnh chưa lưu khi đóng form.
- Thiết kế cần xác nhận:
  - Frame kết quả mở hộp (Giftbox 1/2) trái spec; đang làm theo spec.
  - Các frame quà hiện vật đang hiện thành màn "đủ 6 icon", vì spec chưa có dữ liệu quà.
  - Nền mờ phía sau màn lịch sử thông báo.
  - Cột ID admin hiện 8 ký tự đầu (D010), nên mọi user demo đều là `d0000000`.
  - Màn chiến dịch: lịch chọn một tháng, giờ chính xác tới phút.
- Spec cần sửa cho khớp code:
  - Dòng "F008 không ghi trực tiếp notifications": nay ghi qua `notification.StoreInTx` trong cùng transaction.
  - Body lỗi 422 của F012 dùng dạng chung `error.fields[]`.
  - Ghi chú phạm vi nút "đọc tất cả" (FR-402).
  - Quy tắc tô sáng menu khi xem hồ sơ người khác.
- R1 (P8): ngân sách 5 s của trình duyệt trùng hạn 5 s của DB, nên một lần DB treo có thể chỉ ghi INFO thay vì ERROR. Cần quyết dùng WARN hay giữ như hiện tại.

### Kỹ thuật
- `go test -race` cần cgo/gcc (cài trong WSL hoặc chạy ở CI). Repo chưa có workflow CI.
- Highlight phải cộng tim của mọi kudo: khoảng 230–350 ms ở 63 nghìn kudos / 315 nghìn tim. Nếu dữ liệu thật lớn tới mức đó thì cần cache hoặc lưu sẵn tổng tim. Trang admin sâu khoảng 0,5 s, tìm nội dung ở màn kiểm duyệt tới khoảng 1,5 s, đều dưới hạn 5 s.
- Link ảnh ký sẵn hết hạn sau 1 giờ nếu để trang mở lâu.
- Trạng thái lỗi lần tải đầu của Highlight / Spotlight / sidebar chưa có test, vì cần một điểm gây lỗi phía Go.
- Spec `write-kudo` để lại kudos "E2E …" trong DB local.
- Sau mỗi lần chạy test Go integration cần seed lại `live`, vì test xoá chiến dịch x2.
- File `.git/index.lock` rỗng nhiều lần bị bỏ lại. Nguyên nhân: git trong WSL (Go build ghi thông tin vcs) và git trên Windows thay nhau ghi `.git/index`, và một tiến trình git bị dừng giữa chừng để lại file khoá. Mỗi lần commit tôi đều kiểm không có tiến trình git nào chạy rồi mới xoá. Gợi ý: đặt `GOFLAGS=-buildvcs=false` khi build trong WSL.
- Các gợi ý review chưa làm của từng phase nằm trong mục Delivery của file phase tương ứng.

### Sự cố trong lượt chạy
- WSL treo khoảng 07:13–10:08 ngày 28/11 (xem `run-summary-p3-p5.md`).
- Go API bị dừng mỗi khi phiên agent đã khởi động nó kết thúc. Đã chuyển sang khởi động tách rời (`setsid -f`).
- Ở P11, một lệnh Playwright MCP đã in JWT phiên test của tài khoản `saa.admin.e2e` ra transcript. Token ký bằng khoá local của Supabase local và hết hạn khoảng 04/12/2026, nên rủi ro thấp: chỉ dùng được với stack trên máy này. Nếu muốn chắc thì đổi `supabase/signing_keys.json` rồi chạy lại `npm run e2e:session`. Các lượt sau đã cấm in cookie và token.
- Lần đầu chạy `gh pr create`, `gh` không có repo mặc định nên nhắm sang remote `upstream` (repo của tổ chức). Lệnh bị từ chối và không tạo gì. PR được mở lại trên repo `manhpd-3692/saa-2025`.

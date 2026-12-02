# Hướng Dẫn Deploy & Nộp Bài — Signal Grid Daily (Reddit Game of the Day Hackathon 2026)

> **Deadline nộp bài**: `2026-12-08 18:00 PT` = **`2026-12-09 09:00 sáng giờ Việt Nam (ICT)`**.
> **Mục tiêu giải thưởng**: Pool `$35,000` (Best Daily Game `$15,000`, `10 × $1,000` Honorable Mentions, `5 × $200` Feedback Awards).

---

## Bước 1 — Kiểm tra build & test local trước khi upload

Mở Command Prompt (`cmd`) hoặc PowerShell tại thư mục dự án:

```cmd
cd C:\Users\Vu\.gemini\antigravity\scratch\reddit-game-of-the-day
npm run typecheck
npm run build
npm test
```

Nếu muốn tự chơi thử trên trình duyệt máy local trước:

```cmd
npm run preview
```
Mở `http://127.0.0.1:4173` (nhấn `Ctrl+C` để tắt sau khi test xong).

> **Lưu ý trên Windows PowerShell**: Nếu gặp lỗi `npm.ps1 cannot be loaded`, chạy qua `cmd /c "npm ..."` hoặc mở **Command Prompt (cmd.exe)** thay vì PowerShell.

---

## Bước 2 — Tạo tài khoản Reddit Developer & Test Subreddit (`< 200` thành viên)

1. Đăng nhập tài khoản Reddit của bạn tại `https://www.reddit.com`.
2. Tạo một **Public Subreddit** riêng để test & cho ban giám khảo chấm điểm (luật hackathon yêu cầu subreddit **public** và **dưới 200 thành viên**):
   - Ví dụ: `r/SignalGridDailyTest` (hoặc `r/SignalGridDailyPlay`).
   - Đặt chế độ **Public** (không đặt Private để giám khảo Devpost truy cập được mà không cần duyệt!).
3. Vào `https://developers.reddit.com/` và chấp nhận Developer Terms nếu là lần đầu.

---

## Bước 3 — Đăng nhập Devvit CLI & Upload App (KHÔNG submit Public Store Review)

> ⚠️ **QUAN TRỌNG theo luật Hackathon**: Chỉ `upload` app ở trạng thái unlisted/private để cài vào test subreddit — **KHÔNG** bấm "Publish / Submit for public app review" trong lúc thi!

```cmd
cd C:\Users\Vu\.gemini\antigravity\scratch\reddit-game-of-the-day
npx devvit login
```
Trình duyệt sẽ mở trang OAuth của Reddit — nhấn **Allow**.

Kiểm tra tên app trong `devvit.json`:
- Hiện đang là `"name": "signal-grid-daily"` (17 ký tự, hợp lệ `3..20` ký tự thường + gạch nối).
- Nếu tên này đã có người đăng ký trên Reddit, đổi `"name"` thành tên chưa trùng (ví dụ `"signal-grid-day26"`), giữ nguyên các phần khác.

Upload build lên Devvit:

```cmd
npm run build
npx devvit upload
```

Cài đặt app vào test subreddit của bạn (thay `SignalGridDailyTest` bằng tên subreddit bạn vừa tạo):

```cmd
npx devvit install SignalGridDailyTest
```

*(Hoặc chạy `npx devvit playtest SignalGridDailyTest` để live-reload trực tiếp trên subreddit test.)*

---

## Bước 4 — Tạo Live Interactive Post trên Subreddit Test

1. Mở `https://www.reddit.com/r/<TenSubredditCuaBan>/`.
2. Khi cài app, trigger `onAppInstall` tự tạo sẵn 1 bài **Signal Grid Daily**.
3. Bạn cũng có thể bấm menu **Mod Tools / Subreddit overflow menu (`...`) → `Create Signal Grid Daily Post`** bất cứ lúc nào để tạo bài mới.
4. Chơi thử 1 ván trực tiếp trong bài Reddit đó, xác nhận:
   - Board load mượt trên cả desktop & mobile.
   - Khi giải xong, modal **CIRCUIT LOCKED** hiện ra, Leaderboard Redis cập nhật tên Reddit (`u/...`) và Streak `🔥 1d`.
   - Bấm **Copy Reddit Comment** (hoặc **Post to Thread**) để dán 1 comment mẫu vào chính bài post đó cho giám khảo thấy vòng lặp social thực tế!

---

## Bước 5 — Quay Video Demo ngắn (`< 2 phút`, khuyến nghị ~60–90 giây)

1. Dùng kịch bản chi tiết trong file [`DEVPOST_SUBMISSION.md`](./DEVPOST_SUBMISSION.md) (mục **90-Second Demo Video Script**).
2. Quay màn hình bằng OBS / Xbox Game Bar (`Win + G`) / Loom ngay trên **bài Reddit thật** (cho thấy game chạy native trong Reddit post!).
3. Upload lên YouTube (Unlisted hoặc Public) hoặc Vimeo để lấy link dán vào Devpost.

---

## Bước 6 — Nộp bài lên Devpost + Gửi Feedback Survey (`$200`)

1. Truy cập `https://redditgameofday2026.devpost.com/` → **Join Hackathon** → **Start Project**.
2. Điền các trường từ [`DEVPOST_SUBMISSION.md`](./DEVPOST_SUBMISSION.md):
   - **Project Name**: `Signal Grid Daily`
   - **App URL**: link app trên `https://developers.reddit.com/apps/<ten-app-cua-ban>`
   - **Live Subreddit & Post URL**: link trực tiếp tới bài Reddit đang chạy game (`https://www.reddit.com/r/<Subreddit>/comments/...`)
   - **Images**: upload 2 ảnh preview chất lượng cao `assets/01-game-gameplay.png` và `assets/02-game-win-share.png`
   - **Demo Video**: link video `< 2 phút`
   - **Source Repo (tuỳ chọn)**: push repo sạch lên GitHub (nhớ kiểm tra đã có `README.md` ở thư mục gốc — đã tạo sẵn!)
3. **Săn thêm giải `$200 Most Valuable Feedback` (5 giải)**:
   - Mở form Feedback Survey của hackathon trên trang Devpost / r/Devvit.
   - Dùng nội dung kỹ thuật chi tiết trong [`DEVVIT_SDK_FEEDBACK_200USD.md`](./DEVVIT_SDK_FEEDBACK_200USD.md) (có trích dẫn chính xác file `.d.ts`, schema `config-file.v1.json`, bundle size `4.4 MB`, và Windows/npm 11 DX).

---

## Bước 7 — Lưu ý Nhận Thưởng & Thuế từ Việt Nam (W-8BEN)

- Việt Nam **đủ điều kiện hợp lệ** tham gia Reddit Game of the Day Hackathon trên Devpost.
- Nếu thắng giải tiền mặt (`$200` / `$1,000` / `$15,000`), Devpost/Reddit sẽ gửi email yêu cầu xác minh danh tính và điền form thuế **IRS Form W-8BEN** (dành cho cá nhân không cư trú tại Mỹ) để nhận thanh toán qua chuyển khoản quốc tế / PayPal / Wise mà không bị khấu trừ sai mức thuế Mỹ.
- Chuẩn bị sẵn thông tin khớp với giấy tờ tùy thân (CCCD/Hộ chiếu, tên không dấu khớp tài khoản ngân hàng nhận USD, địa chỉ thường trú tại Việt Nam).

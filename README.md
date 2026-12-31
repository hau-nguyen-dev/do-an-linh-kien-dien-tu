# nét. Tech Store — Hệ Thống Thương Mại Điện Tử Bán Thiết Bị Công Nghệ

> **Đồ án học phần**: Các chủ đề nâng cao về hệ thống kinh doanh điện tử  
> **Lớp**: KHD5 — Học kỳ I, Năm học 2026 - 2027  
> **Trường**: Kỹ thuật và Công nghệ — Đại học Huế (HUET)  
> **Giảng viên hướng dẫn**: Thầy Phạm Trung Đức  
> **Nhóm thực hiện**: Nhóm 5 - Nguyễn Thanh Hậu, Nguyễn Trần Hoài Vĩ, Trần Hữu Khánh Hưng

---

## ✨ 1. Tính Năng Chính

**Trang bán hàng (`index.html`)**
* Banner slide trang chủ; 6 danh mục (điện thoại, laptop, máy tính bảng, âm thanh, đồng hồ, phụ kiện) với 31 sản phẩm mẫu có phiên bản và tồn kho.
* Tìm kiếm không phân biệt dấu tiếng Việt, xem nhanh, giỏ hàng, danh sách yêu thích.
* Đăng ký tài khoản có mã OTP gửi qua email, đăng nhập, quên mật khẩu, đổi email trong hồ sơ.
* Sổ địa chỉ nhận hàng (nhiều địa chỉ, có mặc định), tự điền lúc thanh toán.
* Đặt hàng COD hoặc chuyển khoản QR, mã giảm giá, giao tiêu chuẩn (miễn phí) hoặc giao nhanh (30.000₫).
* Lịch sử đơn hàng, hủy đơn chưa xử lý, đánh giá và bình luận sản phẩm.
* Gợi ý trên trang chi tiết: **sản phẩm tương tự** (giá, thông số, thương hiệu) và **mua kèm** (học từ đơn hàng, thiếu dữ liệu thì dùng luật danh mục).
* Email báo trạng thái đơn: đã nhận đơn, đã nhận tiền, đang giao, đã giao, đã hủy (gửi tới email đã xác thực của tài khoản).
* Chatbot chăm sóc khách hàng **nét. Care** (trả lời theo luật): tư vấn và so sánh sản phẩm, gợi ý mã giảm giá, chính sách, tra đơn, gửi phiếu hỗ trợ.

**Trang quản trị (`admin.html`)**
* Tổng quan và báo cáo doanh thu, cảnh báo tồn kho, xuất Excel.
* Quản lý đơn hàng, khách hàng, sản phẩm, banner, mã ưu đãi.
* Trả lời đánh giá, bình luận và phiếu hỗ trợ.
* Cấu hình thanh toán QR và thông tin cửa hàng.

**Công nghệ sử dụng**

| Phần | Công nghệ |
| :--- | :--- |
| Backend | Node.js (≥ 22.5), Express 5, ES modules |
| Cơ sở dữ liệu | SQLite qua `node:sqlite` có sẵn trong Node.js |
| Giao diện | React 18, Tailwind CSS, Babel chạy trên trình duyệt (tải từ CDN), Quill cho trang quản trị |
| Đóng gói giao diện | Script Python gộp `frontend/src` thành `index.html` và `admin.html` |
| Bảo mật | Token ký HMAC (hết hiệu lực khi đổi mật khẩu), mật khẩu băm scrypt, giới hạn đăng nhập sai |
| Triển khai | Docker, Fly.io |

> ⚠️ Giao diện tải React, Babel, Tailwind và font từ CDN nên **máy chạy demo cần có mạng**.

---

## 🛠 2. Cài Đặt Môi Trường

### Node.js (bắt buộc)
1. Tải **Node.js 24 LTS** (tối thiểu `22.13`) tại [https://nodejs.org/](https://nodejs.org/) và cài mặc định (nhớ chọn *"Add to PATH"*).
   * ⚠️ Backend dùng `node:sqlite` tích hợp sẵn, **không chạy được trên Node 18 hoặc 20**.
2. Kiểm tra trong PowerShell hoặc Command Prompt:
   ```bash
   node -v
   npm -v
   ```

### Python 3 (chỉ cần khi sửa giao diện)
Dùng để đóng gói lại `index.html` và `admin.html` (xem mục 7).

### Git và VS Code
* Git: [https://git-scm.com/](https://git-scm.com/)
* VS Code: [https://code.visualstudio.com/](https://code.visualstudio.com/), nên cài thêm `SQLite Viewer` và `Tailwind CSS IntelliSense`.

---

## ⚠️ 3. Quy Tắc Quan Trọng Về Đường Dẫn Thư Mục

Khi tải hoặc sao chép dự án về máy tính của từng thành viên, **bắt buộc tuân thủ quy tắc sau**:
* ✅ **Đường dẫn chuẩn (KHÔNG dấu tiếng Việt, KHÔNG khoảng trắng)**:
  * Ví dụ chuẩn: `D:\projects\net-tech-store` hoặc `C:\workspace\net-tech-store` hoặc `D:\KHD5\net-tech-store`
* ❌ **Tránh đặt đường dẫn có dấu tiếng Việt hoặc dấu cách**:
  * Ví dụ lỗi: `D:\Đồ Án Nhóm 4\net-tech-store` hoặc `C:\Users\Nguyễn Văn A\Desktop\đồ án\...`
  * *Lý do*: Đường dẫn có dấu tiếng Việt có thể khiến Node.js và SQLite gặp lỗi không tìm thấy file (`ENOENT` hoặc lỗi mã hóa Unicode đường dẫn).
* 💡 Các file khởi chạy `.bat` dùng đường dẫn tương đối (`%~dp0`) nên để dự án ở ổ `C:`, `D:` hay `E:` đều chạy được mà không cần sửa code.

---

## 📥 4. Tải Và Cài Đặt Dự Án

```bash
git clone https://github.com/hau-nguyen-dev/do-an-linh-kien-dien-tu.git
cd do-an-linh-kien-dien-tu
cd backend
npm install
cd ..
```

Sau đó tạo file cấu hình: sao chép `backend/.env.example` thành `backend/.env` và điền tối thiểu:

| Biến | Ý nghĩa |
| :--- | :--- |
| `ADMIN_USERNAME` | Tên đăng nhập quản trị |
| `ADMIN_PASSWORD` | Mật khẩu quản trị, từ 8 ký tự |
| `ADMIN_TOKEN_SECRET` | Chuỗi ngẫu nhiên dài để ký phiên đăng nhập |

Tạo chuỗi ngẫu nhiên:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Tài khoản quản trị chỉ được tạo tự động khi CSDL **chưa có** tài khoản nào. **Không** commit file `.env`.

---

## 🚀 5. Khởi Chạy

### Cách 1: Nhấp đúp file `.bat` (Windows)
1. [`start_backend.bat`](start_backend.bat): chạy server cổng `5000`. Giữ cửa sổ này mở.
2. [`start_frontend.bat`](start_frontend.bat): mở trang bán hàng.
3. [`start_admin.bat`](start_admin.bat): mở trang quản trị.

### Cách 2: Dòng lệnh
```bash
cd backend
npm start
```
Rồi mở:
* Trang bán hàng: <http://localhost:5000/index.html>
* Trang quản trị: <http://localhost:5000/admin.html>

Khi khởi động, server in thêm địa chỉ LAN để mở thử trên điện thoại cùng mạng.

### Mã OTP khi chạy trên máy cá nhân
Nếu chưa cấu hình email, mã OTP **in ra cửa sổ terminal của backend**. Muốn gửi email thật, điền một trong hai cách trong `backend/.env`:
* Gmail SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (mật khẩu ứng dụng 16 ký tự).
* Resend: `RESEND_API_KEY`.

Cấu hình này dùng chung cho email báo trạng thái đơn hàng. Chưa cấu hình thì terminal chỉ in tiêu đề thư. Muốn trong thư có nút "Xem đơn hàng", đặt thêm `PUBLIC_BASE_URL` (địa chỉ cửa hàng). Thư lỗi được thử lại, tối đa 3 lần; xem kết quả trong chi tiết đơn ở trang quản trị.

Mã gồm 6 chữ số, hiệu lực 10 phút, tối đa 5 lần nhập sai, chờ 60 giây trước khi gửi lại.

---

## 🗄 6. Cấu Trúc Thư Mục Và Cơ Sở Dữ Liệu

```text
├── backend/
│   ├── server.js            # Máy chủ Express, phục vụ cả API và giao diện
│   ├── routes/              # API: products, orders, auth, addresses, payment, support, admin...
│   ├── services/            # Nghiệp vụ: giá đơn, tồn kho, voucher, OTP, email, payOS, chatbot, báo cáo
│   ├── middleware/          # Phân quyền admin/khách, giới hạn đăng nhập sai
│   ├── config/              # Kết nối SQLite, nâng cấp CSDL, biến môi trường, tỉnh thành
│   ├── catalog/             # Dữ liệu sản phẩm mẫu và lệnh nhập
│   ├── init_db.js           # Đưa CSDL về dữ liệu mẫu (có sao lưu bản cũ)
│   └── seed.sqlite          # CSDL mẫu sạch
├── frontend/
│   ├── index.html           # Trang bán hàng (file đã đóng gói)
│   ├── admin.html           # Trang quản trị (file đã đóng gói)
│   ├── scripts/             # bundle.py, build_admin.py
│   └── src/                 # Mã nguồn: components, pages, services, utils, admin, data
├── tools/                   # Kiểm thử, dữ liệu demo, công cụ phụ
├── Dockerfile, fly.toml     # Cấu hình triển khai
└── start_*.bat              # File khởi chạy nhanh
```

### Cơ sở dữ liệu
* Mặc định là `backend/database.sqlite`, đổi bằng biến `DB_PATH` trong `backend/.env`. File chưa tồn tại thì server tự tạo từ `seed.sqlite`.
* Gồm 16 bảng (sản phẩm, đơn hàng, người dùng, địa chỉ, mã giảm giá, đánh giá, bình luận, banner, mã OTP, phiếu hỗ trợ, email đơn hàng...).
* Server báo lỗi "không đúng cấu trúc" nếu file CSDL thuộc phiên bản quá cũ. Khi đó chạy lệnh reset bên dưới.

### Reset về dữ liệu mẫu
Dừng server, rồi chạy ở thư mục gốc:
```bash
npm run db:init
```
CSDL đang dùng được đổi tên thành `*.truoc-reset-<thời gian>.sqlite`, sau đó chép lại từ `seed.sqlite`.

### Dữ liệu demo cho buổi thuyết trình
```bash
node tools/seed_demo_orders.mjs            # tạo khách và đơn hàng mẫu trong 11 tháng gần nhất
node tools/seed_demo_orders.mjs --remove   # gỡ dữ liệu mẫu
```
Ngày của đơn mẫu tính theo ngày chạy, nên chạy lại vào sáng ngày demo. Script tự sao lưu CSDL trước khi sửa.

### Nhập lại danh mục sản phẩm
```bash
npm run catalog:import -- backend/database.sqlite    # chỉ thêm sản phẩm chưa có
npm run catalog:images                               # vẽ lại ảnh sản phẩm SVG
```
Lệnh nhập **không đọc `backend/.env`**: nếu bạn dùng `DB_PATH` khác, hãy truyền đúng đường dẫn đó.

---

## 🎨 7. Sửa Giao Diện

Trang web chạy từ hai file đã đóng gói, **không đọc trực tiếp `frontend/src`**. Sau khi sửa mã nguồn, chạy ở thư mục gốc:

```bash
npm run bundle              # đóng gói cả hai trang
npm run bundle:storefront   # chỉ trang bán hàng
npm run bundle:admin        # chỉ trang quản trị
```

* **Không sửa thẳng `index.html` hoặc `admin.html`**: lần đóng gói sau sẽ ghi đè.
* Phần lớn mã trang quản trị nằm trong `frontend/scripts/build_admin.py`; một số màn hình nằm ở `frontend/src/admin/`.

---

## 🧪 8. Kiểm Thử

Chạy ở thư mục gốc (sau khi đã `npm install` trong `backend`):
```bash
npm test
```
Bộ test gồm giỏ hàng, tiện ích giao diện, đánh giá và bình luận, báo cáo, tài khoản, đặt hàng, thanh toán, danh mục, banner, chatbot, email OTP, gợi ý sản phẩm và email đơn hàng. Các test dùng CSDL tạm, không đụng dữ liệu thật.

Chạy riêng một file:
```bash
node --test tools/test_orders.mjs
```

### Đo chất lượng gợi ý "Mua kèm"
```bash
node tools/evaluate_recommendations.mjs              # trên đơn trong CSDL
node tools/evaluate_recommendations.mjs --simulate   # trên đơn mô phỏng, từ 114 đến 10.000 đơn
```
Công cụ đưa vào một sản phẩm của đơn hàng và đếm số lần đoán đúng sản phẩm mua cùng trong 4 gợi ý, so với cách chọn hàng bán chạy và chọn ngẫu nhiên. Đơn mẫu và đơn mô phỏng do script sinh ra, nên kết quả **không phải** độ chính xác trên khách hàng thật.

---

## 💳 9. Thanh Toán QR Và Quản Trị

Đăng nhập trang quản trị, vào tab **Thanh toán & QR**.

### Cách 1: QR thủ công
* Nhập mã ngân hàng VietQR (`SHB`, `MB`, `VCB`...), số tài khoản, tên chủ tài khoản viết HOA không dấu; hoặc tải ảnh QR (PNG/JPEG/WebP, dưới 1,5MB).
* Quét thử bằng app ngân hàng để chắc đúng chủ tài khoản.
* Khách chuyển khoản xong, kiểm tra sao kê rồi bấm **Xác nhận đã nhận tiền**.
* Đơn chưa thanh toán tự hủy sau 24 giờ.

### Cách 2: QR tự động qua payOS
* Lấy 3 khóa tại [my.payos.vn](https://my.payos.vn) và điền `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, cùng `PUBLIC_BASE_URL` (địa chỉ https của cửa hàng).
* Sau khi deploy, bấm **Đăng ký webhook payOS** một lần.
* Đơn chưa thanh toán tự hủy sau 30 phút.
* Để trống 3 khóa thì cửa hàng dùng QR thủ công.

Nên đổi mật khẩu quản trị ngay trong tab này (mục 4 của tab).

---

## ☁️ 10. Deploy Lên Fly.io

Cần [`flyctl`](https://fly.io/docs/flyctl/install/) và tài khoản Fly.io đang có phương thức thanh toán.

```bash
fly auth login
fly apps create net-tech-store-hue          # tên app phải duy nhất, nếu đổi thì sửa cả fly.toml
fly volumes create net_data --region sin --size 1
fly secrets set ADMIN_USERNAME=admin ADMIN_PASSWORD='<mật khẩu admin>' ADMIN_TOKEN_SECRET='<chuỗi ngẫu nhiên>'
fly secrets set RESEND_API_KEY='<khóa Resend>' SMTP_FROM='<địa chỉ gửi đã xác minh>'
fly deploy --ha=false                        # chỉ 1 máy vì SQLite gắn với 1 volume
```

* ⚠️ **Phải cấu hình email** (Resend hoặc SMTP) trên bản deploy, nếu không khách không đăng ký hay lấy lại mật khẩu được.
* Thêm 4 biến payOS bằng `fly secrets set` nếu dùng QR tự động.
* `NODE_ENV`, `TRUST_PROXY`, `DB_PATH` đã khai báo trong `fly.toml`. **Không** commit `.env` hay file `.sqlite` đang dùng.
* Sao lưu CSDL: `fly ssh sftp get /data/database.sqlite` hoặc `fly volumes snapshots list`.
* Server tự tính lại giá và tổng tiền khi tạo đơn, nên khách không thể tự đặt giá thấp.

---

## 🌿 11. Quy Trình Làm Việc Nhóm Bằng Git

1. **Trước khi code**, lấy code mới nhất:
   ```bash
   git checkout main
   git pull origin main
   ```
2. **Tạo nhánh riêng** cho tính năng:
   ```bash
   git checkout -b feature/filter-products
   ```
3. **Lưu thay đổi**:
   ```bash
   git status                         # Xem các file vừa sửa
   git add <các file đã sửa>
   git commit -m "feat: mo ta ngan gon chuc nang vua sua"
   git push -u origin feature/filter-products
   ```
4. **Tạo Pull Request** trên GitHub (**"Compare & pull request"**). Nhóm trưởng duyệt và **"Merge pull request"** vào `main`.

---

## 👥 12. Phân Công Nhiệm Vụ (Nhóm 5 — Lớp KHD5)
| STT | Thành viên | Vai trò | Phân hệ phụ trách chính |
| :---: | :--- | :---: | :--- |
| 1 | **Nguyễn Trần Hoài Vĩ** | Nhóm trưởng | • Quản lý tiến độ, thiết kế kiến trúc tổng thể và CSDL SQLite.<br>• Đăng nhập, phân quyền, OTP email, quên mật khẩu.<br>• Đặt hàng phía server: tính giá, tồn kho, mã giảm giá.<br>• Thanh toán COD, VietQR, payOS.<br>• Triển khai Docker và Fly.io.<br> • Kiểm thử và hoàn thiện báo cáo học thuật.|
| 2 | **Nguyễn Thanh Hậu** | Thành viên | • Thiết kế Design System trên Figma.<br>• Trang chủ và banner slide, danh mục, tìm kiếm, chi tiết sản phẩm.<br>• Giỏ hàng, thanh toán, lịch sử đơn hàng, yêu thích.<br>• Trang tài khoản và sổ địa chỉ.<br>• Dữ liệu và hình ảnh sản phẩm mẫu. |
| 3 | **Trần Hữu Khánh Hưng** | Thành viên | • Trang quản trị: đơn hàng, sản phẩm, banner, mã ưu đãi, khách hàng.<br>• Báo cáo doanh thu, cảnh báo tồn kho, xuất Excel.<br>• Đánh giá, bình luận và giới hạn tần suất gửi chống spam.<br>• Chatbot nét. Care và phiếu hỗ trợ. |

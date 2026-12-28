# Bảng Kiểm Soát & Nhắc Lịch Đăng YouTube (Static HTML/JS)

Ứng dụng tĩnh 100% (HTML + CSS + Vanilla JS), **không cần database hay backend**, mở trực tiếp bằng trình duyệt hoặc đẩy thẳng lên **GitHub Pages**.

## Tính năng chính
- **Hàng đợi ưu tiên (vào là thấy ngay):** Tự động tính hạn đăng tiếp theo (`Ngày gần nhất + Chu kỳ ngày`), xếp các video gần đến hạn hoặc quá hạn lên đầu bảng kèm đếm ngược số ngày còn lại.
- **Cấu hình động Long & Shorts cho mọi kênh:** Mỗi kênh đều có sẵn cả 2 khung **Long** và **Shorts**. Kênh nào chưa đăng Shorts chỉ cần để trống ô *Chu kỳ (số ngày)*.
- **Chốt lịch 1-click:** Khi đặt lịch xong video mới trên YouTube Studio, bấm **`✓ Đã đặt lịch`** để tự cộng thêm 1 chu kỳ (có nút **Hoàn tác**).
- **Bảng tầm nhìn 14–30 ngày:** Nhìn trước ngày nào bị trùng lịch nhiều kênh để chủ động sản xuất sớm.
- **Lưu trữ & Đồng bộ không cần DB:**
  - Tự động lưu tức thì vào `localStorage` trên trình duyệt.
  - **🔗 Copy Link đồng bộ:** Mã hoá toàn bộ trạng thái vào URL `#sync=...` để gửi qua điện thoại / máy khác mở phát ăn ngay.
  - **💾 Xuất `data.js`:** Tải file `data.js` mới về chép đè vào repo khi muốn lưu cứng lên GitHub Pages.

## Đẩy lên GitHub Pages (chỉ 1 phút)
Mở terminal tại thư mục `D:\OutSoure\youtube schedule`:

```powershell
git init
git add .
git commit -m "Init YouTube schedule dashboard"
git branch -M main
git remote add origin https://github.com/<username>/<repo-name>.git
git push -u origin main
```

Sau đó trên GitHub vào **Settings → Pages → Build and deployment**:
- **Source:** `Deploy from a branch`
- **Branch:** `main` / `(root)` → **Save**.

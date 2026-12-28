/**
 * CẤU HÌNH MẶC ĐỊNH LỊCH ĐĂNG YOUTUBE (5 KÊNH — LỆCH PHA KHUNG GIỜ ĐỨC & MỸ)
 * -------------------------------------------------------------------------
 * Bạn có thể sửa trực tiếp ngay trên Bảng cấu hình dạng lưới (Grid) trên web,
 * hoặc bấm "Xuất data.js" để tải file này về và git push lên GitHub Pages.
 *
 * Quy đổi khung giờ Mùa Đông (Mùa Hè DST bật công tắc sẽ tự lùi 1h VN):
 * - Karten Blick (DE):     19:45 VN = 13:45 Đức (sau giờ nghỉ trưa văn phòng)
 * - WeltKompass (DE):      21:30 VN = 15:30 Đức (đón trước sóng tan sở 1 tiếng)
 * - Wilde Typen Short(DE): 22:00 VN = 16:00 Đức (tàu điện tan làm; ngày có Long đổi 13:30 VN)
 * - Wilde Typen Long (DE): 22:45 VN = 16:45 Đức (vừa về tới nhà nghỉ ngơi)
 * - Tiefenblick Doku (DE): 00:15 VN = 18:15 Đức (index 2h nổ đúng Primetime TV 20:15 Đức)
 * - Subsurface (US):       03:00 VN = 15:00 EST / 12:00 PST / 20:00 UK (khung vàng Mỹ)
 */
window.DEFAULT_SCHEDULE_CONFIG = {
  settings: {
    remindBeforeDays: 3,
    horizonDays: 14,
    dstSummer: false
  },
  channels: [
    {
      id: "wilde-typen",
      name: "Wilde Typen",
      market: "Động vật",
      tz: "DE",
      color: "#d97706",
      studioUrl: "",
      long: {
        intervalDays: 5,
        countPerCycle: 1,
        lastDate: "2026-12-25",
        publishTime: "22:45",
        note: "Ngày lên Long: đẩy Short về 13:30 VN"
      },
      shorts: {
        intervalDays: 1,
        countPerCycle: 1,
        lastDate: "2026-12-29",
        publishTime: "22:00",
        note: "2 short đặt đến 29/12 (ca phụ 13:30)"
      }
    },
    {
      id: "weltkompass",
      name: "WeltKompass",
      market: "Địa lý",
      tz: "DE",
      color: "#0284c7",
      studioUrl: "",
      long: {
        intervalDays: 5,
        countPerCycle: 1,
        lastDate: "2026-12-26",
        publishTime: "21:30",
        note: ""
      },
      shorts: {
        intervalDays: "",
        countPerCycle: 1,
        lastDate: "",
        publishTime: "",
        note: ""
      }
    },
    {
      id: "karten-blick",
      name: "Karten Blick",
      market: "Bản đồ",
      tz: "DE",
      color: "#7c3aed",
      studioUrl: "",
      long: {
        intervalDays: 5,
        countPerCycle: 1,
        lastDate: "2026-12-27",
        publishTime: "19:45",
        note: ""
      },
      shorts: {
        intervalDays: "",
        countPerCycle: 1,
        lastDate: "",
        publishTime: "",
        note: ""
      }
    },
    {
      id: "tiefenblick-doku",
      name: "Tiefenblick Doku",
      market: "Siêu công trình",
      tz: "DE",
      color: "#e11d48",
      studioUrl: "https://www.youtube.com/@TiefenblickDokuDE",
      long: {
        intervalDays: 6,
        countPerCycle: 1,
        lastDate: "2026-12-27",
        publishTime: "00:15",
        note: "Đón sóng Smart TV 20:15 Đức"
      },
      shorts: {
        intervalDays: "",
        countPerCycle: 1,
        lastDate: "",
        publishTime: "",
        note: ""
      }
    },
    {
      id: "subsurface",
      name: "Subsurface",
      market: "Documentary",
      tz: "US",
      color: "#059669",
      studioUrl: "https://www.youtube.com/@SubsurfaceDocsUS",
      long: {
        intervalDays: 6,
        countPerCycle: 1,
        lastDate: "2026-12-26",
        publishTime: "03:00",
        note: "15:00 EST / 12:00 PST (hẹn lịch rạng sáng VN)"
      },
      shorts: {
        intervalDays: "",
        countPerCycle: 1,
        lastDate: "",
        publishTime: "",
        note: ""
      }
    }
  ]
};

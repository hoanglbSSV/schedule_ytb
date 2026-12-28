(function () {
  "use strict";

  // v2 storage loads the newly staggered DE & US publish times cleanly
  const STORAGE_KEY = "yt_schedule_tracker_state_v2";
  const HASH_KEY = "yt_schedule_default_hash_v2";

  localStorage.removeItem("yt_schedule_tracker_state_v1");
  localStorage.removeItem("yt_schedule_default_hash_v1");
  localStorage.removeItem("yt_schedule_theme_v1");
  document.documentElement.removeAttribute("data-theme");

  const WEEKDAYS_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const WEEKDAYS_LONG = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy"
  ];

  // ---------- Pure Calendar-Day Utilities ----------
  function parseYMD(str) {
    if (!str || typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return null;
    }
    const parts = str.split("-").map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
    if (
      dt.getFullYear() !== parts[0] ||
      dt.getMonth() !== parts[1] - 1 ||
      dt.getDate() !== parts[2]
    ) {
      return null;
    }
    return dt;
  }

  function formatYMD(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getTodayYMD() {
    const now = new Date();
    return formatYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0));
  }

  function addDays(ymd, days) {
    const dt = parseYMD(ymd);
    if (!dt || !Number.isFinite(Number(days))) return null;
    dt.setDate(dt.getDate() + Number(days));
    return formatYMD(dt);
  }

  function diffDays(targetYMD, baseYMD) {
    const a = parseYMD(targetYMD);
    const b = parseYMD(baseYMD);
    if (!a || !b) return null;
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcA - utcB) / 86400000);
  }

  function formatDisplayDate(ymd, includeWeekday) {
    const dt = parseYMD(ymd);
    if (!dt) return "—";
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    if (!includeWeekday) return `${dd}/${mm}/${yyyy}`;
    return `${WEEKDAYS_LONG[dt.getDay()]}, ${dd}/${mm}/${yyyy}`;
  }

  function formatCompactWDDate(ymd) {
    const dt = parseYMD(ymd);
    if (!dt) return "—";
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    return `${WEEKDAYS_SHORT[dt.getDay()]}, ${dd}/${mm}/${yyyy}`;
  }

  function formatShortDM(ymd) {
    const dt = parseYMD(ymd);
    if (!dt) return "—";
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    return `${dd}/${mm}`;
  }

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function simpleHash(obj) {
    const str = JSON.stringify(obj);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function encodeStateToBase64(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeStateFromBase64(b64) {
    const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
    const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  // ---------- Timezone Conversion Helpers (VN <-> DE / US) ----------
  function detectTz(ch) {
    if (ch.tz === "US" || ch.tz === "DE") return ch.tz;
    if (/us|mỹ|en-us|subsurface/i.test(`${ch.name} ${ch.market}`)) return "US";
    return "DE";
  }

  function adjustTimeForDST(hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
    if (!state.settings.dstSummer) return hhmm;
    const [h, m] = hhmm.split(":").map(Number);
    const shifted = (h + 23) % 24;
    return `${String(shifted).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  /**
   * Given base winter VN time (HH:MM) and channel market ("DE" or "US"),
   * returns the local time string (e.g. "13:45 DE" or "15:00 EST").
   * Note: In winter, VN (UTC+7) -> DE (UTC+1) is -6h; VN -> EST (UTC-5) is -12h.
   * When DST is active, effective VN publish time shifts -1h while local target time stays constant!
   */
  function getLocalTimeLabel(winterVnHHMM, tz) {
    if (!winterVnHHMM || !/^\d{2}:\d{2}$/.test(winterVnHHMM)) return "—";
    const [h, m] = winterVnHHMM.split(":").map(Number);
    const offset = tz === "US" ? -12 : -6;
    const localH = (((h + offset) % 24) + 24) % 24;
    const hhStr = String(localH).padStart(2, "0");
    const mmStr = String(m).padStart(2, "0");
    const suffix = tz === "US" ? "EST" : "DE";
    return `${hhStr}:${mmStr} ${suffix}`;
  }

  // ---------- Normalize & State Initialization ----------
  function normalizeTrack(raw) {
    const t = raw || {};
    const iv =
      t.intervalDays === "" || t.intervalDays === null || t.intervalDays === undefined
        ? ""
        : Math.max(0, parseInt(t.intervalDays, 10) || 0);
    const cnt = Math.max(1, parseInt(t.countPerCycle, 10) || 1);
    return {
      intervalDays: iv === 0 ? "" : iv,
      countPerCycle: cnt,
      lastDate: parseYMD(t.lastDate) ? t.lastDate : "",
      publishTime: typeof t.publishTime === "string" ? t.publishTime : "",
      note: typeof t.note === "string" ? t.note : ""
    };
  }

  function normalizeState(raw) {
    const base = raw && typeof raw === "object" ? raw : {};
    const settings = base.settings || {};
    const channels = Array.isArray(base.channels) ? base.channels : [];
    return {
      settings: {
        remindBeforeDays: Math.max(1, Math.min(14, parseInt(settings.remindBeforeDays, 10) || 3)),
        horizonDays: [10, 14, 21, 30].includes(parseInt(settings.horizonDays, 10))
          ? parseInt(settings.horizonDays, 10)
          : 14,
        dstSummer: Boolean(settings.dstSummer)
      },
      channels: channels.map((ch, idx) => ({
        id: ch.id || `ch-${Date.now()}-${idx}`,
        name: typeof ch.name === "string" && ch.name.trim() ? ch.name : `Kênh ${idx + 1}`,
        market: typeof ch.market === "string" ? ch.market : "",
        tz: detectTz(ch),
        color: /^#[0-9a-fA-F]{6}$/.test(ch.color || "") ? ch.color : "#2563eb",
        studioUrl: typeof ch.studioUrl === "string" ? ch.studioUrl : "",
        long: normalizeTrack(ch.long),
        shorts: normalizeTrack(ch.shorts)
      }))
    };
  }

  const defaultConfig = normalizeState(window.DEFAULT_SCHEDULE_CONFIG || { channels: [] });
  const currentDefaultHash = simpleHash(defaultConfig);

  let state = null;
  let activeFilter = "all";
  let undoSnapshot = null;
  let toastTimer = null;
  let lastKnownToday = getTodayYMD();
  let fpInstances = [];
  let sortableInstance = null;

  function loadInitialState() {
    if (window.location.hash && window.location.hash.startsWith("#sync=")) {
      try {
        const rawB64 = window.location.hash.slice(6);
        const imported = normalizeState(decodeStateFromBase64(rawB64));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
        localStorage.setItem(HASH_KEY, currentDefaultHash);
        history.replaceState(null, "", window.location.pathname + window.location.search);
        state = imported;
        showToast("Đã đồng bộ lịch mới từ đường dẫn");
        return;
      } catch (err) {
        console.warn("Không đọc được mã #sync trên URL:", err);
      }
    }

    const savedRaw = localStorage.getItem(STORAGE_KEY);
    const savedHash = localStorage.getItem(HASH_KEY);
    if (savedRaw) {
      try {
        const parsed = normalizeState(JSON.parse(savedRaw));
        state = parsed;
        if (
          savedHash &&
          savedHash !== currentDefaultHash &&
          simpleHash(parsed) !== currentDefaultHash
        ) {
          const banner = document.getElementById("updateBanner");
          if (banner) banner.hidden = false;
        } else if (!savedHash) {
          localStorage.setItem(HASH_KEY, currentDefaultHash);
        }
        return;
      } catch (err) {
        console.warn("Dữ liệu localStorage lỗi, dùng cấu hình mặc định:", err);
      }
    }

    state = deepClone(defaultConfig);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(HASH_KEY, currentDefaultHash);
  }

  function saveState(quietPill) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const pill = document.getElementById("savePill");
    if (pill && !quietPill) {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      pill.textContent = `Đã lưu ${hh}:${mm}`;
    }
  }

  // ---------- Track Evaluation ----------
  function evaluateTrack(channel, typeKey) {
    const track = channel[typeKey];
    const today = getTodayYMD();
    const interval = parseInt(track.intervalDays, 10);
    const hasConfig = Number.isFinite(interval) && interval > 0 && Boolean(parseYMD(track.lastDate));

    if (!hasConfig) {
      return {
        active: false,
        channelId: channel.id,
        channelName: channel.name,
        channelColor: channel.color,
        channelMarket: channel.market,
        channelTz: channel.tz || "DE",
        typeKey,
        typeLabel: typeKey === "long" ? "Long" : "Shorts",
        track
      };
    }

    const nextDueDate = addDays(track.lastDate, interval);
    const daysLeft = diffDays(nextDueDate, today);
    const lastDelta = diffDays(track.lastDate, today);
    const threshold = state.settings.remindBeforeDays;

    let bucket = "safe";
    let pillClass = "pill-safe";
    let dotClass = "dot-safe";
    let barColor = "var(--safe-dot)";
    let countdownText = `Còn ${daysLeft} ngày`;

    if (daysLeft < 0) {
      bucket = "overdue";
      pillClass = "pill-overdue";
      dotClass = "dot-danger";
      barColor = "var(--danger-dot)";
      countdownText = `Quá hạn ${Math.abs(daysLeft)} ngày`;
    } else if (daysLeft === 0) {
      bucket = "overdue";
      pillClass = "pill-overdue";
      dotClass = "dot-danger";
      barColor = "var(--danger-dot)";
      countdownText = "Hạn hôm nay";
    } else if (daysLeft <= threshold) {
      bucket = "urgent";
      pillClass = "pill-warn";
      dotClass = "dot-warn";
      barColor = "var(--warn-dot)";
      countdownText = daysLeft === 1 ? "Ngày mai (1 ngày)" : `Còn ${daysLeft} ngày`;
    } else if (daysLeft <= threshold + 2) {
      bucket = "soon";
      pillClass = "pill-soon";
      dotClass = "dot-soon";
      barColor = "var(--soon-dot)";
      countdownText = `Còn ${daysLeft} ngày`;
    }

    let progressPct = 0;
    let progressCaption = "";
    if (lastDelta > 0) {
      progressPct = 12;
      progressCaption = `Đệm +${lastDelta} ngày`;
    } else {
      const elapsed = Math.abs(lastDelta);
      progressPct = Math.min(100, Math.max(8, Math.round((elapsed / interval) * 100)));
      progressCaption = `${elapsed}/${interval} ngày`;
    }

    const cadenceDesc =
      interval === 1
        ? track.countPerCycle > 1
          ? `Hằng ngày (${track.countPerCycle} video)`
          : "Hằng ngày"
        : track.countPerCycle > 1
          ? `${interval} ngày / ${track.countPerCycle} video`
          : `${interval} ngày / video`;

    const prevLabel =
      lastDelta > 0
        ? `Đặt đến ${formatShortDM(track.lastDate)}`
        : `Gần nhất ${formatShortDM(track.lastDate)}`;

    return {
      active: true,
      channelId: channel.id,
      channelName: channel.name,
      channelColor: channel.color,
      channelMarket: channel.market,
      channelTz: channel.tz || "DE",
      typeKey,
      typeLabel: typeKey === "long" ? "Long" : "Shorts",
      track,
      interval,
      nextDueDate,
      daysLeft,
      lastDelta,
      bucket,
      pillClass,
      dotClass,
      barColor,
      countdownText,
      progressPct,
      progressCaption,
      cadenceDesc,
      prevLabel
    };
  }

  function getAllActiveEvaluations() {
    const items = [];
    for (const ch of state.channels) {
      const l = evaluateTrack(ch, "long");
      if (l.active) items.push(l);
      const s = evaluateTrack(ch, "shorts");
      if (s.active) items.push(s);
    }
    items.sort((a, b) => {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      if (a.typeKey !== b.typeKey) return a.typeKey === "long" ? -1 : 1;
      return a.channelName.localeCompare(b.channelName, "vi");
    });
    return items;
  }

  // ---------- Render Top Filter Bar, Ledger Table & 14-Day Matrix ----------
  function renderTopAndMatrix() {
    const items = getAllActiveEvaluations();
    const counts = { overdue: 0, urgent: 0, soon: 0, safe: 0 };
    for (const it of items) {
      counts[it.bucket] = (counts[it.bucket] || 0) + 1;
    }

    document.getElementById("countAll").textContent = items.length;
    document.getElementById("kpiOverdueVal").textContent = counts.overdue;
    document.getElementById("kpiUrgentVal").textContent = counts.urgent;
    document.getElementById("kpiSoonVal").textContent = counts.soon;
    document.getElementById("kpiSafeVal").textContent = counts.safe;

    document.querySelectorAll(".filter-tab[data-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-filter") === activeFilter);
    });

    const alertCount = counts.overdue + counts.urgent;
    if (counts.overdue > 0) {
      document.title = `(${counts.overdue} quá hạn) Lịch phát hành YouTube`;
    } else if (alertCount > 0) {
      document.title = `(${alertCount} sắp tới hạn) Lịch phát hành YouTube`;
    } else {
      document.title = `Lịch phát hành YouTube (${state.channels.length} kênh)`;
    }

    renderLedger(items);
    renderMatrix();
    refreshIcons();
  }

  function renderLedger(items) {
    const tbody = document.getElementById("queueTableBody");
    const filtered =
      activeFilter === "all" ? items : items.filter((it) => it.bucket === activeFilter);

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr>
        <td colspan="5" class="empty-ledger">
          ${
            items.length === 0
              ? "Chưa có lịch nào được bật. Hãy điền chu kỳ ngày và mốc gần nhất ở bảng cấu hình bên dưới."
              : "Không có video nào nằm trong bộ lọc này."
          }
        </td>
      </tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((it) => {
        const iconName = it.typeKey === "long" ? "film" : "smartphone";
        const vnTime = adjustTimeForDST(it.track.publishTime);
        const localTime = getLocalTimeLabel(it.track.publishTime, it.channelTz);
        const timeHtml = it.track.publishTime
          ? `<span class="sched-time">${escapeHtml(vnTime)} VN · ${escapeHtml(localTime)}</span>`
          : "";
        const noteHtml = it.track.note
          ? `<div class="ch-note-line">${escapeHtml(it.track.note)}</div>`
          : "";
        const nextShortDM = formatShortDM(it.nextDueDate);
        const isUrgentRow = it.daysLeft <= state.settings.remindBeforeDays;
        const btnCls = isUrgentRow ? "btn-confirm-urgent" : "btn-confirm";

        const todayQuickBtn =
          it.daysLeft < 0
            ? `<button type="button" class="btn btn-outline btn-sm" data-action="mark-today" data-channel="${escapeHtml(
                it.channelId
              )}" data-type="${it.typeKey}" title="Đặt mốc đăng mới là hôm nay">Hôm nay</button>`
            : "";

        return `
        <tr class="${it.daysLeft <= 0 ? "row-overdue" : ""}">
          <td>
            <div class="urgency-cell">
              <span class="status-pill ${it.pillClass}">
                <span class="status-dot ${it.dotClass}"></span>
                <span>${escapeHtml(it.countdownText)}</span>
              </span>
              <div class="cycle-meter">
                <div class="cycle-track">
                  <div class="cycle-fill" style="width:${it.progressPct}%;background:${it.barColor};"></div>
                </div>
                <span class="cycle-caption">${escapeHtml(it.progressCaption)}</span>
              </div>
            </div>
          </td>

          <td>
            <div class="ch-cell">
              <div class="ch-main-line">
                <span class="ch-swatch" style="background:${escapeHtml(it.channelColor)}"></span>
                <span class="ch-title">${escapeHtml(it.channelName)}</span>
                <span class="fmt-badge fmt-${it.typeKey}">
                  <i data-lucide="${iconName}"></i>
                  <span>${it.typeLabel}</span>
                </span>
              </div>
              ${noteHtml}
            </div>
          </td>

          <td>
            <div class="sched-flow">
              <span class="sched-prev">${escapeHtml(it.prevLabel)}</span>
              <span class="sched-arrow"><i data-lucide="arrow-right"></i></span>
              <span class="sched-next">${escapeHtml(formatDisplayDate(it.nextDueDate, true))}</span>
              ${timeHtml}
            </div>
          </td>

          <td>
            <span class="cadence-text">${escapeHtml(it.cadenceDesc)}</span>
          </td>

          <td>
            <div class="action-cell">
              <button
                type="button"
                class="btn btn-sm ${btnCls}"
                data-action="advance-cycle"
                data-channel="${escapeHtml(it.channelId)}"
                data-type="${it.typeKey}"
                title="Xác nhận đã đặt lịch xong ngày ${escapeHtml(formatDisplayDate(it.nextDueDate, false))}"
              >
                <i data-lucide="check"></i>
                <span>Đã đặt ${escapeHtml(nextShortDM)}</span>
              </button>
              ${todayQuickBtn}
            </div>
          </td>
        </tr>`;
      })
      .join("");
  }

  function renderMatrix() {
    const horizon = state.settings.horizonDays;
    const today = getTodayYMD();
    const days = [];
    for (let i = 0; i < horizon; i++) {
      const ymd = addDays(today, i);
      const dt = parseYMD(ymd);
      const wd = dt.getDay();
      days.push({
        ymd,
        isToday: i === 0,
        isWeekend: wd === 0 || wd === 6,
        wdShort: i === 0 ? "Hôm nay" : WEEKDAYS_SHORT[wd],
        dm: formatShortDM(ymd),
        dueCount: 0,
        longCount: 0
      });
    }

    document.querySelectorAll(".seg-btn[data-horizon]").forEach((b) => {
      b.classList.toggle("active", parseInt(b.getAttribute("data-horizon"), 10) === horizon);
    });

    const theadHtml = `
      <tr>
        <th>Kênh (${state.channels.length})</th>
        ${days
          .map(
            (d) => `
          <th class="${d.isToday ? "col-today" : ""} ${d.isWeekend ? "col-weekend" : ""}">
            <span class="day-wd">${d.wdShort}</span>
            <span class="day-dm">${d.dm}</span>
          </th>`
          )
          .join("")}
      </tr>`;

    const tbodyHtml = state.channels
      .map((ch) => {
        const longEval = evaluateTrack(ch, "long");
        const shortEval = evaluateTrack(ch, "shorts");

        const cells = days
          .map((d, dayIdx) => {
            const chips = [];

            for (const ev of [longEval, shortEval]) {
              if (!ev.active) continue;
              const label = ev.typeKey === "long" ? "Long" : "Short";
              const deltaFromLast = diffDays(d.ymd, ev.track.lastDate);

              if (d.isToday && ev.daysLeft < 0) {
                days[dayIdx].dueCount += 1;
                if (ev.typeKey === "long") days[dayIdx].longCount += 1;
                chips.push(
                  `<span class="cal-tag cal-tag-overdue" title="Quá hạn từ ${formatDisplayDate(
                    ev.nextDueDate,
                    false
                  )}">! ${label}</span>`
                );
              }

              if (deltaFromLast <= 0 && Math.abs(deltaFromLast) % ev.interval === 0) {
                days[dayIdx].dueCount += 1;
                if (ev.typeKey === "long") days[dayIdx].longCount += 1;
                chips.push(
                  `<span class="cal-tag cal-tag-scheduled" title="Đã lên lịch sẵn">✓ ${label}</span>`
                );
              } else if (deltaFromLast === ev.interval) {
                days[dayIdx].dueCount += 1;
                if (ev.typeKey === "long") days[dayIdx].longCount += 1;
                const cls = ev.typeKey === "long" ? "cal-tag-due" : "cal-tag-due-short";
                chips.push(
                  `<span class="cal-tag ${cls}" title="Kỳ cần đặt lịch tiếp theo">● ${label}</span>`
                );
              } else if (deltaFromLast > ev.interval && deltaFromLast % ev.interval === 0) {
                days[dayIdx].dueCount += 1;
                if (ev.typeKey === "long") days[dayIdx].longCount += 1;
                chips.push(
                  `<span class="cal-tag cal-tag-proj" title="Chu kỳ dự kiến">${label}</span>`
                );
              }
            }

            const tdCls = [d.isToday ? "col-today" : "", d.isWeekend ? "col-weekend" : ""]
              .filter(Boolean)
              .join(" ");

            return `<td class="${tdCls}">
              <div class="cell-stack">${chips.join("")}</div>
            </td>`;
          })
          .join("");

        return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="ch-swatch" style="background:${escapeHtml(ch.color)}"></span>
              <span>${escapeHtml(ch.name)}</span>
            </div>
          </td>
          ${cells}
        </tr>`;
      })
      .join("");

    const tfootHtml = `
      <tr>
        <td>Tổng lịch trong ngày</td>
        ${days
          .map((d) => {
            if (d.dueCount === 0) return `<td>·</td>`;
            if (d.longCount >= 2 || d.dueCount >= 3) {
              return `<td><span class="load-badge-busy" title="Trùng ${d.longCount} Long / tổng ${d.dueCount} video">${d.dueCount}</span></td>`;
            }
            return `<td>${d.dueCount}</td>`;
          })
          .join("")}
      </tr>`;

    document.getElementById("matrixHead").innerHTML = theadHtml;
    document.getElementById("matrixBody").innerHTML = tbodyHtml;
    document.getElementById("matrixFoot").innerHTML = tfootHtml;
    document.getElementById("horizonTitleSpan").textContent = horizon;
  }

  // ---------- Section 3: Editable Configuration Data Grid ----------
  function destroyPickers() {
    for (const fp of fpInstances) {
      try {
        fp.destroy();
      } catch (_) {}
    }
    fpInstances = [];
  }

  function buildDuePreviewCellHtml(ev) {
    if (!ev.active) {
      return `<span class="grid-empty-label">Đang bỏ trống</span>`;
    }
    return `
      <div class="grid-due-preview">
        <span class="grid-due-date">${escapeHtml(formatCompactWDDate(ev.nextDueDate))}</span>
        <span class="status-pill ${ev.pillClass}" style="padding:1px 7px;font-size:11px;">
          <span class="status-dot ${ev.dotClass}"></span>
          <span>${escapeHtml(ev.countdownText)}</span>
        </span>
      </div>`;
  }

  function buildQuickActionCellHtml(ev) {
    if (!ev.active) {
      return `<span style="color:var(--ink-muted);font-size:11.5px;">—</span>`;
    }
    const nextDM = formatShortDM(ev.nextDueDate);
    return `
      <button
        type="button"
        class="btn btn-sm btn-confirm"
        data-action="advance-cycle"
        data-channel="${escapeHtml(ev.channelId)}"
        data-type="${ev.typeKey}"
        title="Chốt đã đặt lịch ngày ${escapeHtml(formatDisplayDate(ev.nextDueDate, false))}"
      >
        <i data-lucide="check"></i>
        <span>Chốt ${escapeHtml(nextDM)}</span>
      </button>`;
  }

  function buildLocalTzBadgeHtml(ch, typeKey) {
    const t = ch[typeKey];
    const lbl = getLocalTimeLabel(t.publishTime, ch.tz || "DE");
    if (lbl === "—") return `<span class="local-tz-tag" style="opacity:0.45;">—</span>`;
    const dstPrefix = state.settings.dstSummer
      ? `${adjustTimeForDST(t.publishTime)} VN · `
      : "";
    return `<span class="local-tz-tag">${escapeHtml(dstPrefix + lbl)}</span>`;
  }

  function buildGridTrackCellsHtml(ch, typeKey) {
    const ev = evaluateTrack(ch, typeKey);
    const t = ch[typeKey];
    const isLong = typeKey === "long";
    const iconName = isLong ? "film" : "smartphone";
    const key = `${ch.id}:${typeKey}`;

    return `
      <td>
        <span class="fmt-badge fmt-${typeKey}">
          <i data-lucide="${iconName}"></i>
          <span>${isLong ? "Long" : "Shorts"}</span>
        </span>
      </td>

      <td>
        <div class="grid-num-wrap">
          <input
            type="number"
            min="1"
            max="90"
            placeholder="—"
            class="grid-input"
            data-field="intervalDays"
            data-channel="${escapeHtml(ch.id)}"
            data-type="${typeKey}"
            value="${escapeHtml(t.intervalDays)}"
          />
          <span class="grid-unit">ngày</span>
        </div>
      </td>

      <td>
        <div class="grid-num-wrap">
          <input
            type="number"
            min="1"
            max="20"
            class="grid-input"
            style="width:46px;"
            data-field="countPerCycle"
            data-channel="${escapeHtml(ch.id)}"
            data-type="${typeKey}"
            value="${escapeHtml(t.countPerCycle)}"
          />
        </div>
      </td>

      <td>
        <div class="grid-time-cell">
          <input
            type="text"
            placeholder="--:--"
            class="grid-input js-time-picker"
            data-field="publishTime"
            data-channel="${escapeHtml(ch.id)}"
            data-type="${typeKey}"
            value="${escapeHtml(t.publishTime)}"
          />
          <span data-grid-tz="${escapeHtml(key)}">${buildLocalTzBadgeHtml(ch, typeKey)}</span>
        </div>
      </td>

      <td>
        <div class="grid-date-cell">
          <input
            type="text"
            placeholder="Chọn ngày"
            class="grid-input js-date-picker"
            data-field="lastDate"
            data-channel="${escapeHtml(ch.id)}"
            data-type="${typeKey}"
            value="${escapeHtml(t.lastDate)}"
          />
          <button
            type="button"
            class="cell-icon-btn"
            data-action="mark-today"
            data-channel="${escapeHtml(ch.id)}"
            data-type="${typeKey}"
            title="Đặt thành hôm nay"
          >
            <i data-lucide="calendar-check"></i>
          </button>
          <button
            type="button"
            class="cell-icon-btn"
            data-action="clear-track"
            data-channel="${escapeHtml(ch.id)}"
            data-type="${typeKey}"
            title="Xoá trống dòng này"
          >
            <i data-lucide="x"></i>
          </button>
        </div>
      </td>

      <td data-grid-due="${escapeHtml(key)}">
        ${buildDuePreviewCellHtml(ev)}
      </td>

      <td>
        <input
          type="text"
          placeholder="${isLong ? "Ghi chú tập kế..." : "Ghi chú Shorts..."}"
          class="grid-input"
          data-field="note"
          data-channel="${escapeHtml(ch.id)}"
          data-type="${typeKey}"
          value="${escapeHtml(t.note)}"
        />
      </td>

      <td style="text-align:right;" data-grid-action="${escapeHtml(key)}">
        ${buildQuickActionCellHtml(ev)}
      </td>`;
  }

  function renderChannelGrid() {
    destroyPickers();
    const table = document.getElementById("channelsGrid");

    // Remove existing channel-tbody elements while preserving <thead>
    table.querySelectorAll("tbody.channel-tbody").forEach((tb) => tb.remove());

    const tbodiesHtml = state.channels
      .map((ch) => {
        const longEval = evaluateTrack(ch, "long");
        const shortEval = evaluateTrack(ch, "shorts");
        const tz = ch.tz || "DE";
        const tzCls = tz === "US" ? "tz-toggle-us" : "tz-toggle-de";

        return `
        <tbody class="channel-tbody" data-card-id="${escapeHtml(ch.id)}">
          <tr class="${longEval.active ? "" : "grid-row-inactive"}" data-grid-row="${escapeHtml(
          ch.id
        )}:long">
            <td rowspan="2" class="td-channel-master">
              <div class="ch-master-top">
                <span class="drag-handle" title="Kéo để sắp xếp thứ tự kênh">
                  <i data-lucide="grip-vertical"></i>
                </span>
                <label class="color-swatch-wrap" style="background:${escapeHtml(
                  ch.color
                )}" title="Đổi màu kênh">
                  <input
                    type="color"
                    class="color-picker-input"
                    data-ch-field="color"
                    data-channel="${escapeHtml(ch.id)}"
                    value="${escapeHtml(ch.color)}"
                  />
                </label>
                <input
                  type="text"
                  class="grid-input grid-input-name"
                  title="Sửa tên kênh"
                  data-ch-field="name"
                  data-channel="${escapeHtml(ch.id)}"
                  value="${escapeHtml(ch.name)}"
                />
                <button
                  type="button"
                  class="del-ch-btn"
                  data-action="delete-channel"
                  data-channel="${escapeHtml(ch.id)}"
                  title="Xoá kênh ${escapeHtml(ch.name)}"
                >
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
              <div class="ch-master-sub">
                <button
                  type="button"
                  class="tz-toggle-btn ${tzCls}"
                  data-action="toggle-tz"
                  data-channel="${escapeHtml(ch.id)}"
                  title="Bấm để đổi múi giờ thị trường (Đức DE ↔ Mỹ US)"
                >
                  ${escapeHtml(tz)}
                </button>
                <input
                  type="text"
                  class="grid-input grid-input-market"
                  placeholder="Chủ đề / Ngách..."
                  data-ch-field="market"
                  data-channel="${escapeHtml(ch.id)}"
                  value="${escapeHtml(ch.market)}"
                />
              </div>
            </td>
            ${buildGridTrackCellsHtml(ch, "long")}
          </tr>

          <tr class="${shortEval.active ? "" : "grid-row-inactive"}" data-grid-row="${escapeHtml(
          ch.id
        )}:shorts">
            ${buildGridTrackCellsHtml(ch, "shorts")}
          </tr>
        </tbody>`;
      })
      .join("");

    table.insertAdjacentHTML("beforeend", tbodiesHtml);
    initPickersAndSortable();
    refreshIcons();
  }

  function updateGridRowInPlace(channelId, typeKey) {
    const ch = state.channels.find((c) => c.id === channelId);
    if (!ch) return;
    const ev = evaluateTrack(ch, typeKey);
    const key = `${channelId}:${typeKey}`;

    const row = document.querySelector(`[data-grid-row="${CSS.escape(key)}"]`);
    const tzSpan = document.querySelector(`[data-grid-tz="${CSS.escape(key)}"]`);
    const dueTd = document.querySelector(`[data-grid-due="${CSS.escape(key)}"]`);
    const actTd = document.querySelector(`[data-grid-action="${CSS.escape(key)}"]`);

    if (row) row.classList.toggle("grid-row-inactive", !ev.active);
    if (tzSpan) tzSpan.innerHTML = buildLocalTzBadgeHtml(ch, typeKey);
    if (dueTd) dueTd.innerHTML = buildDuePreviewCellHtml(ev);
    if (actTd) {
      actTd.innerHTML = buildQuickActionCellHtml(ev);
      refreshIcons();
    }
  }

  function initPickersAndSortable() {
    if (window.flatpickr) {
      const vnLocale =
        (window.flatpickr.l10ns && window.flatpickr.l10ns.vn) || "default";

      document.querySelectorAll(".js-date-picker").forEach((el) => {
        const channelId = el.getAttribute("data-channel");
        const typeKey = el.getAttribute("data-type");
        const fp = window.flatpickr(el, {
          locale: vnLocale,
          dateFormat: "Y-m-d",
          altInput: true,
          altFormat: "d/m/Y",
          altInputClass: "grid-input",
          allowInput: false,
          disableMobile: true,
          onChange: function (_selectedDates, dateStr) {
            const ch = state.channels.find((c) => c.id === channelId);
            if (!ch || !ch[typeKey]) return;
            ch[typeKey].lastDate = dateStr;
            saveState();
            updateGridRowInPlace(channelId, typeKey);
            renderTopAndMatrix();
          }
        });
        fpInstances.push(fp);
      });

      document.querySelectorAll(".js-time-picker").forEach((el) => {
        const channelId = el.getAttribute("data-channel");
        const typeKey = el.getAttribute("data-type");
        const fp = window.flatpickr(el, {
          enableTime: true,
          noCalendar: true,
          dateFormat: "H:i",
          time_24hr: true,
          allowInput: true,
          disableMobile: true,
          onChange: function (_selectedDates, timeStr) {
            const ch = state.channels.find((c) => c.id === channelId);
            if (!ch || !ch[typeKey]) return;
            ch[typeKey].publishTime = timeStr;
            saveState();
            updateGridRowInPlace(channelId, typeKey);
            renderTopAndMatrix();
          }
        });
        fpInstances.push(fp);
      });
    }

    const table = document.getElementById("channelsGrid");
    if (window.Sortable && !sortableInstance) {
      sortableInstance = window.Sortable.create(table, {
        draggable: "tbody.channel-tbody",
        handle: ".drag-handle",
        animation: 150,
        ghostClass: "sortable-ghost",
        onEnd: function () {
          const orderedIds = [...table.querySelectorAll("tbody.channel-tbody")].map((tb) =>
            tb.getAttribute("data-card-id")
          );
          state.channels.sort(
            (a, b) => orderedIds.indexOf(a.id) - orderedIds.indexOf(b.id)
          );
          saveState();
          renderTopAndMatrix();
        }
      });
    }
  }

  function syncSettingsInputs() {
    document.getElementById("remindDaysInput").value = state.settings.remindBeforeDays;
    document.getElementById("dstToggle").checked = Boolean(state.settings.dstSummer);
  }

  function renderAll() {
    syncSettingsInputs();
    renderTopAndMatrix();
    renderChannelGrid();
  }

  // ---------- Toast & Undo ----------
  function showToast(msg, withUndo) {
    const toast = document.getElementById("toast");
    const textEl = document.getElementById("toastText");
    const undoBtn = document.getElementById("toastUndoBtn");
    textEl.textContent = msg;
    undoBtn.hidden = !withUndo;
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 6000);
  }

  function pushUndoSnapshot() {
    undoSnapshot = deepClone(state);
  }

  function generateDataJsSource() {
    const jsonPretty = JSON.stringify(state, null, 2);
    return `/**
 * CẤU HÌNH MẶC ĐỊNH LỊCH ĐĂNG YOUTUBE
 * Xuất lúc: ${new Date().toLocaleString("vi-VN")}
 * Ghi đè file data.js trong thư mục repo rồi git push lên GitHub Pages.
 */
window.DEFAULT_SCHEDULE_CONFIG = ${jsonPretty};\n`;
  }

  function triggerBrowserNotificationCheck(manual) {
    if (!("Notification" in window)) {
      if (manual) showToast("Trình duyệt không hỗ trợ thông báo hệ thống");
      return;
    }
    const fire = () => {
      const urgentItems = getAllActiveEvaluations().filter(
        (it) => it.daysLeft <= state.settings.remindBeforeDays
      );
      if (urgentItems.length === 0) {
        if (manual) showToast("Tất cả các kênh đều đang an toàn lịch đăng");
        return;
      }
      const body = urgentItems
        .slice(0, 4)
        .map(
          (it) =>
            `${it.channelName} (${it.typeLabel}): ${it.countdownText} — ${formatShortDM(
              it.nextDueDate
            )}`
        )
        .join("\n");
      new Notification(`Nhắc lịch YouTube (${urgentItems.length} mục sắp tới hạn)`, { body });
      if (manual) showToast("Đã bật thông báo nhắc lịch trên trình duyệt");
    };

    if (Notification.permission === "granted") {
      fire();
    } else if (manual) {
      Notification.requestPermission().then((perm) => {
        if (perm === "granted") fire();
        else showToast("Quyền thông báo trình duyệt đang bị chặn");
      });
    }
  }

  // ---------- Live Clock ----------
  function updateClock() {
    const now = new Date();
    const wd = WEEKDAYS_SHORT[now.getDay()];
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");

    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const deOffset = state.settings.dstSummer ? 2 : 1;
    const usOffset = state.settings.dstSummer ? -4 : -5;
    const deDate = new Date(utcMs + deOffset * 3600000);
    const usDate = new Date(utcMs + usOffset * 3600000);
    const fmtHM = (d) =>
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

    const clockEl = document.getElementById("liveClock");
    if (clockEl) {
      clockEl.innerHTML = `
        <span class="mono" style="color:var(--ink);font-weight:600;">${wd}, ${dd}/${mm}/${yyyy} · ${hh}:${min} VN</span>
        <span class="tz-pill">DE <strong>${fmtHM(deDate)}</strong></span>
        <span class="tz-pill">EST <strong>${fmtHM(usDate)}</strong></span>`;
    }

    const currentToday = getTodayYMD();
    if (currentToday !== lastKnownToday) {
      lastKnownToday = currentToday;
      renderAll();
    }
  }

  // ---------- Events ----------
  function bindEvents() {
    document.getElementById("remindDaysInput").addEventListener("input", (e) => {
      const val = Math.max(1, Math.min(14, parseInt(e.target.value, 10) || 3));
      state.settings.remindBeforeDays = val;
      saveState();
      renderTopAndMatrix();
      state.channels.forEach((ch) => {
        updateGridRowInPlace(ch.id, "long");
        updateGridRowInPlace(ch.id, "shorts");
      });
    });

    document.getElementById("dstToggle").addEventListener("change", (e) => {
      state.settings.dstSummer = e.target.checked;
      saveState();
      updateClock();
      renderTopAndMatrix();
      state.channels.forEach((ch) => {
        updateGridRowInPlace(ch.id, "long");
        updateGridRowInPlace(ch.id, "shorts");
      });
    });

    document.querySelectorAll(".filter-tab[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFilter = btn.getAttribute("data-filter");
        renderTopAndMatrix();
      });
    });

    document.querySelectorAll(".seg-btn[data-horizon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.horizonDays = parseInt(btn.getAttribute("data-horizon"), 10) || 14;
        saveState();
        renderTopAndMatrix();
      });
    });

    document.getElementById("channelsGrid").addEventListener("input", (e) => {
      const target = e.target;
      const channelId = target.getAttribute("data-channel");
      if (!channelId) return;
      const ch = state.channels.find((c) => c.id === channelId);
      if (!ch) return;

      const chField = target.getAttribute("data-ch-field");
      if (chField) {
        ch[chField] = target.value;
        if (chField === "color") {
          const wrap = target.closest(".color-swatch-wrap");
          if (wrap) wrap.style.background = target.value;
        }
        saveState();
        renderTopAndMatrix();
        return;
      }

      const field = target.getAttribute("data-field");
      const typeKey = target.getAttribute("data-type");
      if (!field || !typeKey || !ch[typeKey]) return;
      if (field === "lastDate") return; // Handled by Flatpickr

      if (field === "intervalDays") {
        const raw = target.value.trim();
        ch[typeKey].intervalDays = raw === "" ? "" : Math.max(1, parseInt(raw, 10) || 1);
      } else if (field === "countPerCycle") {
        ch[typeKey].countPerCycle = Math.max(1, parseInt(target.value, 10) || 1);
      } else if (field === "publishTime") {
        ch[typeKey].publishTime = target.value.trim();
      } else {
        ch[typeKey][field] = target.value;
      }

      saveState();
      updateGridRowInPlace(channelId, typeKey);
      renderTopAndMatrix();
    });

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      const channelId = btn.getAttribute("data-channel");
      const typeKey = btn.getAttribute("data-type");
      const ch = state.channels.find((c) => c.id === channelId);

      if (action === "advance-cycle" && ch && ch[typeKey]) {
        const ev = evaluateTrack(ch, typeKey);
        if (!ev.active) return;
        pushUndoSnapshot();
        ch[typeKey].lastDate = ev.nextDueDate;
        saveState();
        renderAll();
        showToast(
          `Đã chốt ${ch.name} (${ev.typeLabel}) lên ngày ${formatDisplayDate(
            ev.nextDueDate,
            false
          )}`,
          true
        );
      } else if (action === "mark-today" && ch && ch[typeKey]) {
        pushUndoSnapshot();
        const today = getTodayYMD();
        ch[typeKey].lastDate = today;
        if (!ch[typeKey].intervalDays) ch[typeKey].intervalDays = typeKey === "long" ? 5 : 1;
        saveState();
        renderAll();
        showToast(
          `Đã đặt mốc ${ch.name} (${typeKey === "long" ? "Long" : "Shorts"}) là hôm nay (${formatShortDM(
            today
          )})`,
          true
        );
      } else if (action === "clear-track" && ch && ch[typeKey]) {
        pushUndoSnapshot();
        ch[typeKey].intervalDays = "";
        ch[typeKey].lastDate = "";
        ch[typeKey].publishTime = "";
        ch[typeKey].note = "";
        saveState();
        renderAll();
        showToast(`Đã xoá trống dòng ${typeKey === "long" ? "Long" : "Shorts"} của ${ch.name}`, true);
      } else if (action === "toggle-tz" && ch) {
        ch.tz = ch.tz === "US" ? "DE" : "US";
        saveState();
        renderAll();
        showToast(`Đã chuyển múi giờ ${ch.name} sang ${ch.tz === "US" ? "Mỹ (EST)" : "Đức (DE)"}`);
      } else if (action === "delete-channel" && ch) {
        if (!confirm(`Xoá kênh "${ch.name}" khỏi bảng theo dõi?`)) return;
        pushUndoSnapshot();
        state.channels = state.channels.filter((c) => c.id !== channelId);
        saveState();
        renderAll();
        showToast(`Đã xoá kênh ${ch.name}`, true);
      }
    });

    document.getElementById("addChannelBtn").addEventListener("click", () => {
      pushUndoSnapshot();
      const palette = ["#d97706", "#0284c7", "#7c3aed", "#059669", "#e11d48", "#4f46e5"];
      const color = palette[state.channels.length % palette.length];
      state.channels.push({
        id: `ch-${Date.now()}`,
        name: `Kênh mới #${state.channels.length + 1}`,
        market: "Tài liệu",
        tz: "DE",
        color,
        studioUrl: "",
        long: {
          intervalDays: 5,
          countPerCycle: 1,
          lastDate: getTodayYMD(),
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
      });
      saveState();
      renderAll();
      showToast("Đã thêm dòng kênh mới vào bảng", true);
    });

    document.getElementById("toastUndoBtn").addEventListener("click", () => {
      if (!undoSnapshot) return;
      state = undoSnapshot;
      undoSnapshot = null;
      saveState();
      renderAll();
      document.getElementById("toast").hidden = true;
    });

    document.getElementById("copySyncUrlBtn").addEventListener("click", () => {
      const encoded = encodeStateToBase64(state);
      const base = window.location.href.split("#")[0];
      const url = `${base}#sync=${encoded}`;
      navigator.clipboard.writeText(url).then(
        () => showToast("Đã copy Link đồng bộ để mở trên thiết bị khác"),
        () => prompt("Copy đường dẫn đồng bộ dưới đây:", url)
      );
    });

    document.getElementById("exportDataJsBtn").addEventListener("click", () => {
      document.getElementById("exportCodeArea").value = generateDataJsSource();
      document.getElementById("exportModal").hidden = false;
    });

    document.getElementById("closeModalBtn").addEventListener("click", () => {
      document.getElementById("exportModal").hidden = true;
    });

    document.getElementById("exportModal").addEventListener("click", (e) => {
      if (e.target.id === "exportModal") e.target.hidden = true;
    });

    document.getElementById("copyDataJsCodeBtn").addEventListener("click", () => {
      const code = document.getElementById("exportCodeArea").value;
      navigator.clipboard.writeText(code).then(() => {
        showToast("Đã copy mã nguồn data.js");
      });
    });

    document.getElementById("downloadDataJsBtn").addEventListener("click", () => {
      const blob = new Blob([generateDataJsSource()], {
        type: "application/javascript;charset=utf-8"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "data.js";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã tải file data.js");
    });

    document.getElementById("importFileBtn").addEventListener("click", () => {
      document.getElementById("importFileInput").click();
    });

    document.getElementById("importFileInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = String(reader.result || "").trim();
          let obj = null;
          if (text.includes("DEFAULT_SCHEDULE_CONFIG")) {
            const eqIdx = text.indexOf("=");
            const jsonPart = text.slice(eqIdx + 1).trim().replace(/;\s*$/, "");
            obj = JSON.parse(jsonPart);
          } else {
            obj = JSON.parse(text);
          }
          pushUndoSnapshot();
          state = normalizeState(obj);
          saveState();
          renderAll();
          showToast("Đã nạp cấu hình từ file", true);
        } catch (err) {
          alert("File không đúng định dạng JSON hoặc data.js");
        }
        e.target.value = "";
      };
      reader.readAsText(file, "utf-8");
    });

    document.getElementById("resetDefaultBtn").addEventListener("click", () => {
      if (!confirm("Khôi phục toàn bộ lịch về cấu hình gốc trong file data.js?")) return;
      pushUndoSnapshot();
      state = deepClone(defaultConfig);
      localStorage.setItem(HASH_KEY, currentDefaultHash);
      document.getElementById("updateBanner").hidden = true;
      saveState();
      renderAll();
      showToast("Đã khôi phục cấu hình mặc định từ data.js", true);
    });

    document.getElementById("applyNewDataJsBtn").addEventListener("click", () => {
      pushUndoSnapshot();
      state = deepClone(defaultConfig);
      localStorage.setItem(HASH_KEY, currentDefaultHash);
      document.getElementById("updateBanner").hidden = true;
      saveState();
      renderAll();
      showToast("Đã áp dụng cấu hình mới từ data.js", true);
    });

    document.getElementById("keepBrowserDataBtn").addEventListener("click", () => {
      localStorage.setItem(HASH_KEY, currentDefaultHash);
      document.getElementById("updateBanner").hidden = true;
    });

    document.getElementById("notifyBtn").addEventListener("click", () => {
      triggerBrowserNotificationCheck(true);
    });
  }

  // ---------- Boot ----------
  loadInitialState();
  bindEvents();
  updateClock();
  renderAll();
  setInterval(updateClock, 15000);
})();

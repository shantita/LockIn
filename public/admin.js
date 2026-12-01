(() => {
  "use strict";

  const API_BASE = "../api";

  const state = {
    admin: null,
    pending: [],
    all: [],
    stats: null,
    rejectTargetId: null,
  };

  // ---------- Helpers ----------

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRupiah(amount) {
    return "Rp " + (Number(amount) || 0).toLocaleString("id-ID");
  }

  function formatDateID(dateStr) {
    if (!dateStr) return "-";
    const parts = String(dateStr).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return escapeHtml(dateStr);
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatDateTimeID(value) {
    if (!value) return "-";
    const str = String(value).trim().replace("T", " ");
    const [datePart, timePart = ""] = str.split(" ");
    const d = String(datePart).split("-").map(Number);
    if (d.length !== 3 || d.some(Number.isNaN)) return escapeHtml(str);
    const dateLabel = new Date(d[0], d[1] - 1, d[2]).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const hm = timePart.slice(0, 5);
    return hm ? `${dateLabel}, ${hm}` : dateLabel;
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4200);
  }

  function setFieldError(id, msg) {
    const errEl = document.getElementById(`err-${id}`);
    const inputEl = document.getElementById(id);
    if (errEl) errEl.textContent = msg;
    if (inputEl) inputEl.classList.add("invalid");
  }

  function clearFieldError(id) {
    const errEl = document.getElementById(`err-${id}`);
    const inputEl = document.getElementById(id);
    if (errEl) errEl.textContent = "";
    if (inputEl) inputEl.classList.remove("invalid");
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(`${API_BASE}/${path}`, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
      ...options,
    });

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    if (!res.ok || !payload || payload.success === false) {
      const message = payload?.message || `Permintaan gagal (HTTP ${res.status}).`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }

    return payload;
  }

  // ---------- Views ----------

  function showLogin() {
    document.getElementById("admin-login-section").classList.remove("hidden");
    document.getElementById("admin-panel").classList.add("hidden");
    document.getElementById("admin-guest").classList.remove("hidden");
    document.getElementById("admin-user").classList.add("hidden");
  }

  function showPanel() {
    document.getElementById("admin-login-section").classList.add("hidden");
    document.getElementById("admin-panel").classList.remove("hidden");
    document.getElementById("admin-guest").classList.add("hidden");
    document.getElementById("admin-user").classList.remove("hidden");
    document.getElementById("admin-name").textContent = state.admin?.nama || "Admin";
    document.getElementById("admin-email").textContent = state.admin?.email || "";
  }

  function renderStats() {
    const el = document.getElementById("admin-stats");
    const s = state.stats;
    if (!s) {
      el.innerHTML = "";
      return;
    }

    const cards = [
      { label: "Menunggu Approval", value: s.pending, cls: "stat-pending" },
      { label: "Sewa Aktif", value: s.aktif, cls: "stat-active" },
      { label: "Selesai", value: s.selesai, cls: "stat-done" },
      { label: "Ditolak", value: s.ditolak, cls: "stat-rejected" },
      { label: "Loker Kosong", value: s.locker_kosong, cls: "" },
      { label: "Loker Dipesan", value: s.locker_dipesan, cls: "stat-pending" },
      { label: "Loker Terisi", value: s.locker_terisi, cls: "" },
      { label: "Total Pendapatan", value: formatRupiah(s.pendapatan), cls: "" },
    ];

    el.innerHTML = cards
      .map(
        (c) => `
        <div class="stat-card ${c.cls}">
          <span class="stat-value">${escapeHtml(c.value)}</span>
          <span class="stat-label">${escapeHtml(c.label)}</span>
        </div>`
      )
      .join("");
  }

  function renderPending() {
    const tbody = document.getElementById("pending-tbody");
    const wrap = document.getElementById("pending-table-wrap");
    const empty = document.getElementById("pending-empty");
    const caption = document.getElementById("pending-caption");

    if (!state.pending.length) {
      tbody.innerHTML = "";
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      caption.textContent = "Tidak ada pengajuan yang menunggu.";
      return;
    }

    wrap.classList.remove("hidden");
    empty.classList.add("hidden");
    caption.textContent = `${state.pending.length} pengajuan menunggu keputusan.`;

    tbody.innerHTML = state.pending
      .map((r) => {
        const unit = String(r.paket).toLowerCase() === "mingguan" ? "minggu" : "hari";
        return `
          <tr>
            <td data-label="Pemohon">
              <strong>${escapeHtml(r.nama_user)}</strong><br>
              <small class="text-muted">${escapeHtml(r.nim_user)} &middot; ${escapeHtml(r.email_user)}</small>
            </td>
            <td data-label="Loker">
              <strong>${escapeHtml(r.nomor_loker)}</strong><br>
              <small class="text-muted">${escapeHtml(r.ukuran)}</small>
            </td>
            <td data-label="Zona">${escapeHtml(r.nama_zona)}</td>
            <td data-label="Paket & Durasi">${escapeHtml(r.paket)} (${escapeHtml(r.jumlah_durasi)} ${unit})</td>
            <td data-label="Periode">
              ${formatDateID(r.tanggal_mulai)} &ndash; ${formatDateID(r.tanggal_selesai)}
            </td>
            <td data-label="Total Biaya"><strong>${formatRupiah(r.total_biaya)}</strong></td>
            <td data-label="Diajukan">${formatDateTimeID(r.created_at)}</td>
            <td data-label="Aksi">
              <div class="row-actions">
                <button type="button" class="btn btn-primary btn-sm btn-approve" data-rental-id="${escapeHtml(r.id)}">
                  Setujui
                </button>
                <button type="button" class="btn btn-danger btn-sm btn-reject" data-rental-id="${escapeHtml(r.id)}">
                  Tolak
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderAll() {
    const tbody = document.getElementById("all-tbody");
    const wrap = document.getElementById("all-table-wrap");
    const empty = document.getElementById("all-empty");

    if (!state.all.length) {
      tbody.innerHTML = "";
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      return;
    }

    wrap.classList.remove("hidden");
    empty.classList.add("hidden");

    const badgeMap = {
      menunggu: ["Menunggu", "badge-pending"],
      aktif: ["Aktif", "badge-active"],
      ditolak: ["Ditolak", "badge-rejected"],
      selesai: ["Selesai", "badge-done"],
    };

    tbody.innerHTML = state.all
      .map((r) => {
        const st = String(r.status || "").toLowerCase();
        const [label, cls] = badgeMap[st] || [st, "badge-occupied"];
        const overdue = Boolean(r.is_overdue) && Number(r.is_overdue) !== 0;
        const adminInfo = r.nama_admin ? escapeHtml(r.nama_admin) : '<span class="text-muted">-</span>';

        return `
          <tr class="${overdue ? "row-overdue" : ""}">
            <td data-label="Pemohon">
              <strong>${escapeHtml(r.nama_user)}</strong><br>
              <small class="text-muted">${escapeHtml(r.nim_user)}</small>
            </td>
            <td data-label="Loker">${escapeHtml(r.nomor_loker)}<br>
              <small class="text-muted">${escapeHtml(r.nama_zona)}</small>
            </td>
            <td data-label="Paket">${escapeHtml(r.paket)}</td>
            <td data-label="Periode">
              ${formatDateID(r.tanggal_mulai)} &ndash; ${formatDateID(r.tanggal_selesai)}
            </td>
            <td data-label="Total Biaya">${formatRupiah(r.total_biaya)}</td>
            <td data-label="Status">
              <div class="status-stack">
                <span class="badge ${cls}">${label}</span>
                ${overdue ? '<span class="badge badge-overdue">OVERDUE</span>' : ""}
                ${st === "ditolak" && r.alasan_penolakan
                  ? `<small class="text-muted returned-at">${escapeHtml(r.alasan_penolakan)}</small>`
                  : ""}
              </div>
            </td>
            <td data-label="Diproses Oleh">${adminInfo}</td>
          </tr>
        `;
      })
      .join("");
  }

  // ---------- Data ----------

  async function refreshAdminData() {
    const [pending, all, stats] = await Promise.all([
      apiFetch("admin.php?action=pending"),
      apiFetch("admin.php?action=all"),
      apiFetch("admin.php?action=stats"),
    ]);

    state.pending = pending.data || [];
    state.all = all.data || [];
    state.stats = stats.data || null;

    renderStats();
    renderPending();
    renderAll();
  }

  async function loadMe() {
    try {
      const payload = await apiFetch("auth.php?action=me");
      const data = payload.data;
      const user = data && (data.id ? data : data.user) ? (data.id ? data : data.user) : null;

      if (user && String(user.role || "") === "admin") {
        state.admin = user;
        showPanel();
        await refreshAdminData();
        return;
      }

      state.admin = null;
      showLogin();

      if (user) {
        const notice = document.getElementById("admin-login-notice");
        notice.textContent = "Akun ini bukan administrator. Silakan login dengan akun admin.";
        notice.classList.remove("hidden");
      }
    } catch {
      state.admin = null;
      showLogin();
    }
  }

  // ---------- Actions ----------

  async function handleApprove(rentalId) {
    const item = state.pending.find((r) => String(r.id) === String(rentalId));
    const label = item ? `${item.nomor_loker} oleh ${item.nama_user}` : "pengajuan ini";
    if (!window.confirm(`Setujui pengajuan ${label}? Loker akan berstatus terisi.`)) return;

    try {
      await apiFetch("admin.php?action=approve", {
        method: "POST",
        body: JSON.stringify({ id: Number(rentalId) }),
      });
      await refreshAdminData();
      showToast("Pengajuan disetujui. Loker kini aktif disewa.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function openRejectModal(rentalId) {
    const item = state.pending.find((r) => String(r.id) === String(rentalId));
    state.rejectTargetId = Number(rentalId);

    document.getElementById("reject-target-info").textContent = item
      ? `${item.nomor_loker} — ${item.nama_user} (${item.nama_zona})`
      : `Pengajuan #${rentalId}`;
    document.getElementById("reject-alasan").value = "";
    clearFieldError("reject-alasan");

    document.getElementById("modal-reject").classList.remove("hidden");
  }

  function closeRejectModal() {
    document.getElementById("modal-reject").classList.add("hidden");
    state.rejectTargetId = null;
  }

  async function submitReject(e) {
    e.preventDefault();
    if (!state.rejectTargetId) return;

    const alasanEl = document.getElementById("reject-alasan");
    const alasan = alasanEl.value.trim();

    if (alasan.length > 255) {
      setFieldError("reject-alasan", "Alasan maksimal 255 karakter.");
      return;
    }

    try {
      await apiFetch("admin.php?action=reject", {
        method: "POST",
        body: JSON.stringify({ id: state.rejectTargetId, alasan }),
      });
      closeRejectModal();
      await refreshAdminData();
      showToast("Pengajuan ditolak. Loker dikembalikan ke status kosong.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleLogin(e) {
    e.preventDefault();

    const email = document.getElementById("admin-login-email").value.trim();
    const password = document.getElementById("admin-login-password").value;
    const notice = document.getElementById("admin-login-notice");

    clearFieldError("admin-login-email");
    clearFieldError("admin-login-password");
    notice.classList.add("hidden");

    let valid = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("admin-login-email", "Format email tidak valid.");
      valid = false;
    }
    if (password.length < 6) {
      setFieldError("admin-login-password", "Password minimal 6 karakter.");
      valid = false;
    }
    if (!valid) return;

    try {
      const payload = await apiFetch("auth.php?action=login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      const user = payload.data;
      if (!user || String(user.role || "") !== "admin") {
        await apiFetch("auth.php?action=logout", { method: "POST", body: "{}" });
        notice.textContent = "Akun ini bukan administrator. Gunakan akun admin.";
        notice.classList.remove("hidden");
        return;
      }

      state.admin = user;
      document.getElementById("admin-login-form").reset();
      showPanel();
      await refreshAdminData();
      showToast(`Selamat datang, ${user.nama}.`, "success");
    } catch (err) {
      notice.textContent = err.message;
      notice.classList.remove("hidden");
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("auth.php?action=logout", { method: "POST", body: "{}" });
    } catch {
      /* tetap bersihkan UI */
    }
    state.admin = null;
    state.pending = [];
    state.all = [];
    state.stats = null;
    showLogin();
    showToast("Logout berhasil.", "info");
  }

  // ---------- Events ----------

  function bindEvents() {
    document.getElementById("admin-login-form").addEventListener("submit", handleLogin);
    document.getElementById("btn-admin-logout").addEventListener("click", handleLogout);
    document.getElementById("btn-admin-refresh").addEventListener("click", async () => {
      try {
        await refreshAdminData();
        showToast("Data dimuat ulang.", "info");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("pending-tbody").addEventListener("click", (e) => {
      const approveBtn = e.target.closest(".btn-approve");
      if (approveBtn) {
        handleApprove(approveBtn.getAttribute("data-rental-id"));
        return;
      }
      const rejectBtn = e.target.closest(".btn-reject");
      if (rejectBtn) {
        openRejectModal(rejectBtn.getAttribute("data-rental-id"));
      }
    });

    document.getElementById("reject-form").addEventListener("submit", submitReject);
    document.getElementById("btn-close-reject").addEventListener("click", closeRejectModal);
    document.getElementById("btn-cancel-reject").addEventListener("click", closeRejectModal);
    document.getElementById("reject-backdrop").addEventListener("click", closeRejectModal);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("modal-reject").classList.contains("hidden")) {
        closeRejectModal();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadMe();
  });
})();

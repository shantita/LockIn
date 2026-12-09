(() => {
  "use strict";

  const API_BASE = "../api";
  const PAGE_SIZE = 5;

  const state = {
    admin: null,
    pending: [],
    active: [],
    all: [],
    users: [],
    stats: null,
    lockers: [],
    zones: [],
    rejectTargetId: null,
    extendTargetId: null,
    releaseTargetId: null,
    lockerEditId: null,
    activeTab: "card-pending",
    pages: { pending: 1, active: 1, lockers: 1, all: 1 },
    selectedLockerIds: new Set(),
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

  function todayISO() {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${mm}-${dd}`;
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

  function clearFormErrors(prefix) {
    document.querySelectorAll(`[id^="err-${prefix}"]`).forEach((el) => {
      el.textContent = "";
    });
    document.querySelectorAll(`.invalid`).forEach((el) => el.classList.remove("invalid"));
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

  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
    document.body.classList.add("modal-open");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
    document.body.classList.remove("modal-open");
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
    setAdminTab(state.activeTab);
  }

  function setAdminTab(target) {
    state.activeTab = target || "card-pending";
    const cards = ["card-pending", "card-active", "card-manual", "card-lockers", "card-history"];
    cards.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle("hidden", state.activeTab !== "all" && state.activeTab !== id);
    });
    document.querySelectorAll("#admin-tabs .admin-tab").forEach((btn) => {
      const isMatch = btn.dataset.target === state.activeTab;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", isMatch ? "true" : "false");
    });
  }

  function getPageRows(listName, rows) {
    const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    state.pages[listName] = Math.min(state.pages[listName], pageCount);
    const start = (state.pages[listName] - 1) * PAGE_SIZE;
    return rows.slice(start, start + PAGE_SIZE);
  }

  function renderPagination(containerId, listName, total) {
    const container = document.getElementById(containerId);
    const pageCount = Math.ceil(total / PAGE_SIZE);
    if (pageCount <= 1) {
      container.innerHTML = "";
      container.classList.add("hidden");
      return;
    }

    const page = state.pages[listName];
    container.classList.remove("hidden");
    container.innerHTML = `
      <span class="pagination-summary">Halaman ${page} dari ${pageCount} · ${total} data</span>
      <div class="pagination-controls">
        <button type="button" class="btn btn-outline btn-sm" data-pagination-list="${listName}" data-page="${page - 1}" ${page === 1 ? "disabled" : ""} aria-label="Halaman sebelumnya">Sebelumnya</button>
        <button type="button" class="btn btn-outline btn-sm" data-pagination-list="${listName}" data-page="${page + 1}" ${page === pageCount ? "disabled" : ""} aria-label="Halaman berikutnya">Berikutnya</button>
      </div>`;
  }

  function renderPage(listName) {
    const renderers = {
      pending: renderPending,
      active: renderActive,
      lockers: renderLockersTable,
      all: renderAll,
    };
    renderers[listName]();
  }

  function renderStats() {
    const el = document.getElementById("admin-stats");
    const s = state.stats;
    if (!s) {
      el.innerHTML = "";
      return;
    }

    const pendingEl = document.getElementById("tab-count-pending");
    const activeEl = document.getElementById("tab-count-active");
    const lockersEl = document.getElementById("tab-count-lockers");
    if (pendingEl) pendingEl.textContent = String(s.pending ?? 0);
    if (activeEl) activeEl.textContent = String(s.aktif ?? 0);
    if (lockersEl) lockersEl.textContent = String((Number(s.locker_kosong) || 0) + (Number(s.locker_terisi) || 0));

    const cards = [
      { label: "Menunggu Approval", value: s.pending, cls: "stat-pending" },
      { label: "Sewa Aktif", value: s.aktif, cls: "stat-active" },
      { label: "Jatuh Tempo", value: s.overdue, cls: s.overdue > 0 ? "stat-rejected" : "" },
      { label: "Loker Kosong", value: s.locker_kosong, cls: "" },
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

  // ---------- 1. Pending ----------

  function renderPending() {
    const tbody = document.getElementById("pending-tbody");
    const wrap = document.getElementById("pending-table-wrap");
    const empty = document.getElementById("pending-empty");
    const caption = document.getElementById("pending-caption");

    if (!state.pending.length) {
      renderPagination("pending-pagination", "pending", 0);
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      caption.textContent = "Tidak ada pengajuan yang menunggu persetujuan.";
      tbody.innerHTML = "";
      return;
    }

    empty.classList.add("hidden");
    wrap.classList.remove("hidden");
    caption.textContent = `${state.pending.length} pengajuan menunggu keputusan Anda.`;
    const rows = getPageRows("pending", state.pending);
    renderPagination("pending-pagination", "pending", state.pending.length);

    tbody.innerHTML = rows
      .map(
        (r) => `
      <tr data-id="${r.id}">
        <td>
          <strong>${escapeHtml(r.nama_user)}</strong>
          <small class="cell-sub">${escapeHtml(r.nim_user || "-")}</small>
        </td>
        <td><strong>${escapeHtml(r.nomor_loker)}</strong><small class="cell-sub">${escapeHtml(r.ukuran)}</small></td>
        <td>${escapeHtml(r.nama_zona)}</td>
        <td>${escapeHtml(r.paket)} &times; ${escapeHtml(r.jumlah_durasi)}</td>
        <td>
          ${formatDateID(r.tanggal_mulai)}
          <small class="cell-sub">s.d. ${formatDateID(r.tanggal_selesai)}</small>
        </td>
        <td>${formatRupiah(r.total_biaya)}</td>
        <td>${formatDateTimeID(r.created_at)}</td>
        <td class="row-actions">
          <button type="button" class="btn btn-primary btn-xs" data-action="approve" data-id="${r.id}">Setujui</button>
          <button type="button" class="btn btn-danger btn-xs" data-action="reject" data-id="${r.id}">Tolak</button>
        </td>
      </tr>`
      )
      .join("");
  }

  // ---------- 2. Active ----------

  function renderActive() {
    const tbody = document.getElementById("active-tbody");
    const wrap = document.getElementById("active-table-wrap");
    const empty = document.getElementById("active-empty");
    const caption = document.getElementById("active-caption");

    if (!state.active.length) {
      renderPagination("active-pagination", "active", 0);
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      caption.textContent = "Belum ada sewa aktif.";
      tbody.innerHTML = "";
      return;
    }

    empty.classList.add("hidden");
    wrap.classList.remove("hidden");

    const overdueCount = state.active.filter((r) => r.is_overdue).length;
    caption.textContent = overdueCount
      ? `${state.active.length} sewa aktif — ${overdueCount} sudah jatuh tempo dan perlu ditindaklanjuti.`
      : `${state.active.length} sewa aktif, semua masih dalam masa sewa.`;
    const rows = getPageRows("active", state.active);
    renderPagination("active-pagination", "active", state.active.length);

    tbody.innerHTML = rows
      .map((r) => {
        const overdue = r.is_overdue;
        const sisaCell = overdue
          ? `<span class="badge badge-overdue">Terlambat ${r.hari_terlambat} hari</span>`
          : `<span class="badge badge-ok">Sisa ${r.sisa_hari} hari</span>`;

        return `
      <tr data-id="${r.id}" class="${overdue ? "overdue-row" : ""}">
        <td>
          <strong>${escapeHtml(r.nama_user)}</strong>
          <small class="cell-sub">${escapeHtml(r.nim_user || "-")}</small>
        </td>
        <td class="contact-cell">
          <a href="mailto:${escapeHtml(r.email_user)}">${escapeHtml(r.email_user)}</a>
        </td>
        <td><strong>${escapeHtml(r.nomor_loker)}</strong><small class="cell-sub">${escapeHtml(r.nama_zona)}</small></td>
        <td>
          ${formatDateID(r.tanggal_mulai)}
          <small class="cell-sub">s.d. ${formatDateID(r.tanggal_selesai)}</small>
        </td>
        <td>${sisaCell}</td>
        <td>${formatRupiah(r.total_biaya)}</td>
        <td class="row-actions">
          <button type="button" class="btn btn-outline btn-xs" data-action="extend" data-id="${r.id}">Perpanjang</button>
          <button type="button" class="btn btn-danger btn-xs" data-action="release" data-id="${r.id}">Kosongkan</button>
        </td>
      </tr>`;
      })
      .join("");
  }

  // ---------- 3. Manual rental ----------

  function populateManualForm() {
    const userSel = document.getElementById("manual-user");
    const lockerSel = document.getElementById("manual-locker");

    userSel.innerHTML =
      '<option value="">— Pilih user —</option>' +
      state.users
        .map((u) => `<option value="${u.id}">${escapeHtml(u.nama)} — ${escapeHtml(u.email)}</option>`)
        .join("");

    const kosong = state.lockers.filter((l) => l.status === "kosong");
    lockerSel.innerHTML = kosong.length
      ? '<option value="">— Pilih loker kosong —</option>' +
        kosong
          .map(
            (l) =>
              `<option value="${l.id}">${escapeHtml(l.nomor_loker)} — ${escapeHtml(l.nama_zona)} (${escapeHtml(l.ukuran)})</option>`
          )
          .join("")
      : '<option value="">Tidak ada loker kosong</option>';

    const tanggal = document.getElementById("manual-tanggal");
    if (!tanggal.value) tanggal.value = todayISO();

    updateManualEstimate();
  }

  function updateManualEstimate() {
    const el = document.getElementById("manual-estimate");
    const lockerId = Number(document.getElementById("manual-locker").value);
    const paket = document.getElementById("manual-paket").value;
    const durasi = Number(document.getElementById("manual-durasi").value) || 0;
    const locker = state.lockers.find((l) => l.id === lockerId);

    if (!locker || durasi < 1) {
      el.textContent = "Pilih loker dan durasi untuk melihat estimasi.";
      return;
    }

    const tarif = paket === "mingguan" ? Number(locker.tarif_mingguan) : Number(locker.tarif_harian);
    const total = tarif * durasi;
    const days = paket === "mingguan" ? durasi * 7 : durasi;
    const mulai = document.getElementById("manual-tanggal").value || todayISO();
    const selesai = new Date(mulai + "T00:00:00");
    selesai.setDate(selesai.getDate() + days);

    el.innerHTML = `Estimasi: <strong>${formatRupiah(total)}</strong> untuk ${durasi} ${paket} (${days} hari) — selesai ${formatDateID(
      selesai.toISOString().slice(0, 10)
    )}`;
  }

  // ---------- 4. Lockers ----------

  function populateZoneFilter() {
    const filter = document.getElementById("filter-locker-zone");
    const current = filter.value;
    filter.innerHTML =
      '<option value="">Semua Zona</option>' +
      state.zones.map((z) => `<option value="${z.id}">${escapeHtml(z.nama_zona)}</option>`).join("");
    filter.value = current;
  }

  function populateZoneSelects() {
    const opts = state.zones.map((z) => `<option value="${z.id}">${escapeHtml(z.nama_zona)}</option>`).join("");
    ["locker-zona", "bulk-zona"].forEach((id) => {
      const sel = document.getElementById(id);
      if (sel) sel.innerHTML = opts;
    });
  }

  function renderLockersTable() {
    const tbody = document.getElementById("lockers-tbody");
    const wrap = document.getElementById("lockers-table-wrap");
    const empty = document.getElementById("lockers-empty");
    const zoneFilter = document.getElementById("filter-locker-zone").value;

    const filteredRows = zoneFilter
      ? state.lockers.filter((l) => String(l.location_id) === String(zoneFilter))
      : state.lockers;
    const rows = getPageRows("lockers", filteredRows);
    renderPagination("lockers-pagination", "lockers", filteredRows.length);

    if (!filteredRows.length) {
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      tbody.innerHTML = "";
      document.getElementById("check-all-lockers").checked = false;
      updateBulkButtons();
      return;
    }

    empty.classList.add("hidden");
    wrap.classList.remove("hidden");

    const statusBadge = {
      kosong: "badge-ok",
      dipesan: "badge-pending",
      terisi: "badge-active",
    };

    tbody.innerHTML = rows
      .map(
        (l) => `
      <tr data-id="${l.id}">
        <td class="col-check">
          <input type="checkbox" class="row-check" data-id="${l.id}"
                 ${state.selectedLockerIds.has(l.id) ? "checked" : ""}
                 ${l.status === "kosong" ? "disabled" : ""}
                 aria-label="Pilih loker ${escapeHtml(l.nomor_loker)}">
        </td>
        <td><strong>${escapeHtml(l.nomor_loker)}</strong></td>
        <td>${escapeHtml(l.nama_zona)}</td>
        <td>${escapeHtml(l.ukuran)}</td>
        <td>${formatRupiah(l.tarif_harian)}</td>
        <td>${formatRupiah(l.tarif_mingguan)}</td>
        <td><span class="badge ${statusBadge[l.status] || ""}">${escapeHtml(l.status)}</span></td>
        <td>${l.nama_penyewa ? escapeHtml(l.nama_penyewa) : '<span class="text-muted">—</span>'}</td>
        <td class="row-actions">
          <button type="button" class="btn btn-outline btn-xs" data-action="edit-locker" data-id="${l.id}">Ubah</button>
          ${
            l.status !== "kosong"
              ? `<button type="button" class="btn btn-danger btn-xs" data-action="release-locker" data-id="${l.id}">Kosongkan</button>`
              : ""
          }
          <button type="button" class="btn btn-danger btn-xs" data-action="delete-locker" data-id="${l.id}">Hapus</button>
        </td>
      </tr>`
      )
      .join("");

    const selectableRows = rows.filter((l) => l.status !== "kosong");
    document.getElementById("check-all-lockers").checked =
      selectableRows.length > 0 && selectableRows.every((l) => state.selectedLockerIds.has(l.id));
    updateBulkButtons();
  }

  // ---------- 5. History ----------

  function renderAll() {
    const tbody = document.getElementById("all-tbody");
    const wrap = document.getElementById("all-table-wrap");
    const empty = document.getElementById("all-empty");

    if (!state.all.length) {
      renderPagination("all-pagination", "all", 0);
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      tbody.innerHTML = "";
      return;
    }

    empty.classList.add("hidden");
    wrap.classList.remove("hidden");
    const rows = getPageRows("all", state.all);
    renderPagination("all-pagination", "all", state.all.length);

    const badgeMap = {
      menunggu: "badge-pending",
      aktif: "badge-active",
      selesai: "badge-ok",
      ditolak: "badge-rejected",
    };

    tbody.innerHTML = rows
      .map(
        (r) => `
      <tr>
        <td><strong>${escapeHtml(r.nama_user)}</strong><small class="cell-sub">${escapeHtml(r.email_user)}</small></td>
        <td>${escapeHtml(r.nomor_loker)}<small class="cell-sub">${escapeHtml(r.nama_zona)}</small></td>
        <td>${escapeHtml(r.paket)} &times; ${escapeHtml(r.jumlah_durasi)}</td>
        <td>
          ${formatDateID(r.tanggal_mulai)}
          <small class="cell-sub">s.d. ${formatDateID(r.tanggal_selesai)}</small>
        </td>
        <td>${formatRupiah(r.total_biaya)}</td>
        <td><span class="badge ${badgeMap[r.status] || ""}">${escapeHtml(r.status)}</span></td>
        <td>${r.nama_admin ? escapeHtml(r.nama_admin) : '<span class="text-muted">—</span>'}</td>
      </tr>`
      )
      .join("");
  }

  // ---------- Data loading ----------

  async function refreshAdminData() {
    const [pending, active, all, stats, users, lockers, zones] = await Promise.all([
      apiFetch("admin.php?action=pending"),
      apiFetch("admin.php?action=active"),
      apiFetch("admin.php?action=all"),
      apiFetch("admin.php?action=stats"),
      apiFetch("admin.php?action=users"),
      apiFetch("admin_lockers.php?action=list"),
      apiFetch("locations.php"),
    ]);

    state.pending = pending.data || [];
    state.active = active.data || [];
    state.all = all.data || [];
    state.stats = stats.data || null;
    state.users = users.data || [];
    state.lockers = (lockers.data || []).map((l) => ({
      ...l,
      id: Number(l.id),
      location_id: Number(l.location_id),
      tarif_harian: Number(l.tarif_harian),
      tarif_mingguan: Number(l.tarif_mingguan),
    }));
    const selectableLockerIds = new Set(
      state.lockers.filter((locker) => locker.status !== "kosong").map((locker) => locker.id)
    );
    state.selectedLockerIds = new Set(
      Array.from(state.selectedLockerIds).filter((id) => selectableLockerIds.has(id))
    );
    state.zones = zones.data || [];

    renderStats();
    renderPending();
    renderActive();
    renderAll();
    populateZoneFilter();
    populateZoneSelects();
    populateManualForm();
    renderLockersTable();
  }

  // ---------- Actions: approve / reject ----------

  async function approveRental(id) {
    try {
      const res = await apiFetch("admin.php?action=approve", {
        method: "POST",
        body: JSON.stringify({ id }),
      });
      showToast(res.message || "Pengajuan disetujui.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function openRejectModal(id) {
    const r = state.pending.find((x) => x.id === id);
    state.rejectTargetId = id;
    document.getElementById("reject-target-info").textContent = r
      ? `${r.nama_user} — loker ${r.nomor_loker} (${r.nama_zona})`
      : "-";
    document.getElementById("reject-alasan").value = "";
    clearFormErrors("reject");
    openModal("modal-reject");
    document.getElementById("reject-alasan").focus();
  }

  async function submitReject(e) {
    e.preventDefault();
    clearFormErrors("reject");

    const alasan = document.getElementById("reject-alasan").value.trim();
    if (alasan.length > 255) {
      setFieldError("reject-alasan", "Alasan maksimal 255 karakter.");
      return;
    }

    try {
      const res = await apiFetch("admin.php?action=reject", {
        method: "POST",
        body: JSON.stringify({ id: state.rejectTargetId, alasan }),
      });
      closeModal("modal-reject");
      showToast(res.message || "Pengajuan ditolak.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Actions: extend ----------

  function openExtendModal(id) {
    const r = state.active.find((x) => x.id === id);
    if (!r) return;

    state.extendTargetId = id;
    document.getElementById("extend-target-info").textContent =
      `${r.nama_user} — loker ${r.nomor_loker}. Saat ini s.d. ${formatDateID(r.tanggal_selesai)}.`;
    document.getElementById("extend-durasi").value = 1;
    clearFormErrors("extend");
    updateExtendPreview();
    openModal("modal-extend");
  }

  function updateExtendPreview() {
    const el = document.getElementById("extend-preview");
    const r = state.active.find((x) => x.id === state.extendTargetId);
    const tambah = Number(document.getElementById("extend-durasi").value) || 0;

    if (!r || tambah < 1) {
      el.textContent = "-";
      return;
    }

    const days = r.paket === "mingguan" ? tambah * 7 : tambah;
    const selesai = new Date(String(r.tanggal_selesai).slice(0, 10) + "T00:00:00");
    selesai.setDate(selesai.getDate() + days);
    el.innerHTML = `Tanggal selesai baru: <strong>${formatDateID(selesai.toISOString().slice(0, 10))}</strong> (+${days} hari)`;
  }

  async function submitExtend(e) {
    e.preventDefault();
    clearFormErrors("extend");

    const tambah = Number(document.getElementById("extend-durasi").value);
    if (!Number.isInteger(tambah) || tambah < 1 || tambah > 365) {
      setFieldError("extend-durasi", "Tambah durasi harus 1 sampai 365.");
      return;
    }

    try {
      const res = await apiFetch("admin.php?action=extend", {
        method: "POST",
        body: JSON.stringify({ id: state.extendTargetId, tambah_durasi: tambah }),
      });
      closeModal("modal-extend");
      showToast(res.message || "Sewa diperpanjang.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Actions: release (kosongkan manual) ----------

  function openReleaseModal(id) {
    const r = state.active.find((x) => x.id === id);
    if (!r) return;

    state.releaseTargetId = id;
    document.getElementById("release-target-info").textContent =
      `${r.nama_user} — loker ${r.nomor_loker} (${r.nama_zona}). Sewa s.d. ${formatDateID(r.tanggal_selesai)}.`;
    document.getElementById("release-alasan").value = "";
    clearFormErrors("release");

    const warn = document.getElementById("release-warning");
    warn.className = r.is_overdue ? "form-notice" : "form-notice form-notice-warn";
    warn.innerHTML = r.is_overdue
      ? `Sewa sudah terlambat <strong>${r.hari_terlambat} hari</strong>. Pastikan Anda sudah menghubungi
         <strong>${escapeHtml(r.email_user)}</strong> untuk menanyakan perpanjangan sebelum mengosongkan.`
      : `Sewa <strong>masih berjalan</strong>. Mengosongkan sekarang akan mengakhiri sewa lebih awal.
         Hubungi <strong>${escapeHtml(r.email_user)}</strong> terlebih dahulu.`;

    openModal("modal-release");
  }

  async function submitRelease(e) {
    e.preventDefault();
    clearFormErrors("release");

    const alasan = document.getElementById("release-alasan").value.trim();
    if (alasan.length > 255) {
      setFieldError("release-alasan", "Catatan maksimal 255 karakter.");
      return;
    }

    try {
      const res = await apiFetch("admin.php?action=return", {
        method: "POST",
        body: JSON.stringify({ id: state.releaseTargetId, alasan }),
      });
      closeModal("modal-release");
      showToast(res.message || "Loker dikosongkan.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Actions: manual rental ----------

  async function submitManualRental(e) {
    e.preventDefault();
    clearFormErrors("manual");

    const userId = Number(document.getElementById("manual-user").value);
    const lockerId = Number(document.getElementById("manual-locker").value);
    const paket = document.getElementById("manual-paket").value;
    const durasi = Number(document.getElementById("manual-durasi").value);
    const tanggal = document.getElementById("manual-tanggal").value;

    let bad = false;
    if (!userId) { setFieldError("manual-user", "Pilih user penyewa."); bad = true; }
    if (!lockerId) { setFieldError("manual-locker", "Pilih loker kosong."); bad = true; }
    if (!Number.isInteger(durasi) || durasi < 1 || durasi > 365) {
      setFieldError("manual-durasi", "Durasi harus 1 sampai 365.");
      bad = true;
    }
    if (!tanggal) { setFieldError("manual-tanggal", "Tanggal mulai wajib diisi."); bad = true; }
    if (bad) return;

    try {
      const res = await apiFetch("admin.php?action=create_rental", {
        method: "POST",
        body: JSON.stringify({
          user_id: userId,
          locker_id: lockerId,
          paket,
          jumlah_durasi: durasi,
          tanggal_mulai: tanggal,
        }),
      });
      showToast(res.message || "Sewa manual dibuat.", "success");
      document.getElementById("manual-rental-form").reset();
      document.getElementById("manual-tanggal").value = todayISO();
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Actions: lockers CRUD ----------

  function openLockerModal(id) {
    clearFormErrors("locker");
    const form = document.getElementById("locker-form");
    form.reset();

    if (id) {
      const l = state.lockers.find((x) => x.id === id);
      if (!l) return;
      state.lockerEditId = id;
      document.getElementById("modal-locker-title").textContent = "Ubah Loker";
      document.getElementById("locker-id").value = l.id;
      document.getElementById("locker-zona").value = l.location_id;
      document.getElementById("locker-nomor").value = l.nomor_loker;
      document.getElementById("locker-ukuran").value = l.ukuran;
      document.getElementById("locker-harian").value = l.tarif_harian;
      document.getElementById("locker-mingguan").value = l.tarif_mingguan;
    } else {
      state.lockerEditId = null;
      document.getElementById("modal-locker-title").textContent = "Tambah Loker";
      document.getElementById("locker-id").value = "";
      document.getElementById("locker-ukuran").value = "Medium";
      document.getElementById("locker-harian").value = 5000;
      document.getElementById("locker-mingguan").value = 28000;
    }

    openModal("modal-locker");
  }

  async function submitLockerForm(e) {
    e.preventDefault();
    clearFormErrors("locker");

    const locationId = Number(document.getElementById("locker-zona").value);
    const nomor = document.getElementById("locker-nomor").value.trim().toUpperCase();
    const ukuran = document.getElementById("locker-ukuran").value;
    const harian = Number(document.getElementById("locker-harian").value);
    const mingguan = Number(document.getElementById("locker-mingguan").value);

    let bad = false;
    if (!locationId) { setFieldError("locker-zona", "Pilih zona."); bad = true; }
    if (!nomor) { setFieldError("locker-nomor", "Nomor loker wajib diisi."); bad = true; }
    if (!Number.isFinite(harian) || harian < 0) { setFieldError("locker-harian", "Tarif harian tidak valid."); bad = true; }
    if (!Number.isFinite(mingguan) || mingguan < 0) { setFieldError("locker-mingguan", "Tarif mingguan tidak valid."); bad = true; }
    if (bad) return;

    const body = {
      location_id: locationId,
      nomor_loker: nomor,
      ukuran,
      tarif_harian: harian,
      tarif_mingguan: mingguan,
    };

    try {
      const res = state.lockerEditId
        ? await apiFetch(`admin_lockers.php?action=update&id=${state.lockerEditId}`, {
            method: "POST",
            body: JSON.stringify(body),
          })
        : await apiFetch("admin_lockers.php?action=create", {
            method: "POST",
            body: JSON.stringify(body),
          });

      closeModal("modal-locker");
      showToast(res.message || "Loker disimpan.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function deleteLocker(id) {
    const l = state.lockers.find((x) => x.id === id);
    if (!confirm(`Hapus loker ${l ? l.nomor_loker : id}? Riwayat sewa loker ini juga akan terhapus.`)) return;

    try {
      const res = await apiFetch(`admin_lockers.php?action=delete&id=${id}`, { method: "POST" });
      showToast(res.message || "Loker dihapus.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function releaseLocker(id) {
    const l = state.lockers.find((x) => x.id === id);
    if (!confirm(`Kosongkan loker ${l ? l.nomor_loker : id}? Sewa aktif di loker ini akan ditandai selesai.`)) return;

    try {
      const res = await apiFetch(`admin_lockers.php?action=release&id=${id}`, { method: "POST" });
      showToast(res.message || "Loker dikosongkan.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Actions: bulk ----------

  function getSelectedLockerIds() {
    return Array.from(state.selectedLockerIds);
  }

  function updateBulkButtons() {
    const ids = getSelectedLockerIds();
    const btnDelete = document.getElementById("btn-bulk-delete");
    if (!btnDelete) return;
    btnDelete.disabled = ids.length === 0;
    btnDelete.textContent = ids.length ? `Hapus Terpilih (${ids.length})` : "Hapus Terpilih";
  }

  async function bulkDelete() {
    const ids = getSelectedLockerIds();
    if (!ids.length) return;
    if (!confirm(`Hapus ${ids.length} loker terpilih? Riwayat sewanya ikut terhapus.`)) return;

    try {
      const res = await apiFetch("admin_lockers.php?action=delete_bulk", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      showToast(res.message || "Loker dihapus.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Bulk create ----------

  function bulkPreview() {
    const prefix = document.getElementById("bulk-prefix").value.trim().toUpperCase();
    const start = Number(document.getElementById("bulk-start").value) || 1;
    const jumlah = Number(document.getElementById("bulk-jumlah").value) || 0;
    const el = document.getElementById("bulk-preview");

    if (jumlah < 1) {
      el.textContent = "Pratinjau nomor: -";
      return;
    }
    const width = String(start + jumlah - 1).length;
    const pad = Math.max(2, width);
    const first = prefix + String(start).padStart(pad, "0");
    const last = prefix + String(start + jumlah - 1).padStart(pad, "0");
    el.innerHTML = `Pratinjau nomor: <strong>${escapeHtml(first)}</strong> … <strong>${escapeHtml(last)}</strong> (${jumlah} loker)`;
  }

  async function submitBulkCreate(e) {
    e.preventDefault();
    clearFormErrors("bulk");

    const locationId = Number(document.getElementById("bulk-zona").value);
    const ukuran = document.getElementById("bulk-ukuran").value;
    const harian = Number(document.getElementById("bulk-harian").value);
    const mingguan = Number(document.getElementById("bulk-mingguan").value);
    const prefix = document.getElementById("bulk-prefix").value.trim().toUpperCase();
    const start = Number(document.getElementById("bulk-start").value);
    const jumlah = Number(document.getElementById("bulk-jumlah").value);

    let bad = false;
    if (!locationId) { setFieldError("bulk-zona", "Pilih zona."); bad = true; }
    if (!prefix) { setFieldError("bulk-prefix", "Awalan nomor wajib diisi."); bad = true; }
    if (!Number.isInteger(start) || start < 1) { setFieldError("bulk-start", "Nomor awal minimal 1."); bad = true; }
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 100) {
      setFieldError("bulk-jumlah", "Jumlah harus 1 sampai 100.");
      bad = true;
    }
    if (!Number.isFinite(harian) || harian < 0) { setFieldError("bulk-harian", "Tarif harian tidak valid."); bad = true; }
    if (!Number.isFinite(mingguan) || mingguan < 0) { setFieldError("bulk-mingguan", "Tarif mingguan tidak valid."); bad = true; }
    if (bad) return;

    const pad = Math.max(2, String(start + jumlah - 1).length);
    const items = [];
    for (let i = 0; i < jumlah; i += 1) {
      items.push({
        location_id: locationId,
        nomor_loker: prefix + String(start + i).padStart(pad, "0"),
        ukuran,
        tarif_harian: harian,
        tarif_mingguan: mingguan,
      });
    }

    try {
      const res = await apiFetch("admin_lockers.php?action=bulk_create", {
        method: "POST",
        body: JSON.stringify({ items }),
      });
      closeModal("modal-bulk-locker");
      showToast(res.message || "Loker ditambahkan.", "success");
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Auth ----------

  async function checkSession() {
    try {
      const res = await apiFetch("auth.php?action=me");
      const user = res.data;
      if (!user) {
        showLogin();
        return;
      }
      if (user.role !== "admin") {
        showLogin();
        document.getElementById("admin-login-notice").textContent =
          "Akun ini bukan administrator. Login dengan akun admin.";
        document.getElementById("admin-login-notice").classList.remove("hidden");
        return;
      }
      state.admin = user;
      showPanel();
      await refreshAdminData();
    } catch {
      showLogin();
    }
  }

  async function submitLogin(e) {
    e.preventDefault();
    clearFormErrors("admin-login");

    const email = document.getElementById("admin-login-email").value.trim();
    const password = document.getElementById("admin-login-password").value;
    const notice = document.getElementById("admin-login-notice");
    notice.classList.add("hidden");

    let bad = false;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("admin-login-email", "Masukkan email yang valid.");
      bad = true;
    }
    if (!password) {
      setFieldError("admin-login-password", "Password wajib diisi.");
      bad = true;
    }
    if (bad) return;

    try {
      const res = await apiFetch("auth.php?action=login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      if (res.data?.role !== "admin") {
        await apiFetch("auth.php?action=logout", { method: "POST" });
        notice.textContent = "Akun ini bukan administrator.";
        notice.classList.remove("hidden");
        return;
      }

      state.admin = res.data;
      document.getElementById("admin-login-form").reset();
      showPanel();
      await refreshAdminData();
    } catch (err) {
      notice.textContent = err.message;
      notice.classList.remove("hidden");
    }
  }

  async function logout() {
    try {
      await apiFetch("auth.php?action=logout", { method: "POST" });
    } catch {
      /* diabaikan */
    }
    state.admin = null;
    showLogin();
  }

  // ---------- Event binding ----------

  function bindEvents() {
    document.getElementById("admin-login-form").addEventListener("submit", submitLogin);
    document.getElementById("btn-admin-logout").addEventListener("click", logout);
    document.getElementById("btn-admin-refresh").addEventListener("click", async () => {
      try {
        await refreshAdminData();
        showToast("Data diperbarui.", "info");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Delegasi: pending + active + lockers
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = Number(btn.dataset.id);

      switch (btn.dataset.action) {
        case "approve":
          approveRental(id);
          break;
        case "reject":
          openRejectModal(id);
          break;
        case "extend":
          openExtendModal(id);
          break;
        case "release":
          openReleaseModal(id);
          break;
        case "edit-locker":
          openLockerModal(id);
          break;
        case "delete-locker":
          deleteLocker(id);
          break;
        case "release-locker":
          releaseLocker(id);
          break;
        default:
          break;
      }
    });

    // Modal reject
    document.getElementById("reject-form").addEventListener("submit", submitReject);
    document.getElementById("btn-close-reject").addEventListener("click", () => closeModal("modal-reject"));
    document.getElementById("btn-cancel-reject").addEventListener("click", () => closeModal("modal-reject"));
    document.getElementById("reject-backdrop").addEventListener("click", () => closeModal("modal-reject"));

    // Modal extend
    document.getElementById("extend-form-admin").addEventListener("submit", submitExtend);
    document.getElementById("extend-durasi").addEventListener("input", updateExtendPreview);
    document.getElementById("btn-close-extend").addEventListener("click", () => closeModal("modal-extend"));
    document.getElementById("btn-cancel-extend").addEventListener("click", () => closeModal("modal-extend"));
    document.getElementById("extend-backdrop").addEventListener("click", () => closeModal("modal-extend"));

    // Modal release
    document.getElementById("release-form").addEventListener("submit", submitRelease);
    document.getElementById("btn-close-release").addEventListener("click", () => closeModal("modal-release"));
    document.getElementById("btn-cancel-release").addEventListener("click", () => closeModal("modal-release"));
    document.getElementById("release-backdrop").addEventListener("click", () => closeModal("modal-release"));

    // Manual rental
    document.getElementById("manual-rental-form").addEventListener("submit", submitManualRental);
    ["manual-locker", "manual-paket", "manual-durasi", "manual-tanggal"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateManualEstimate);
      document.getElementById(id).addEventListener("change", updateManualEstimate);
    });

    // Loker modal
    document.getElementById("locker-form").addEventListener("submit", submitLockerForm);
    document.getElementById("btn-add-locker").addEventListener("click", () => openLockerModal(null));
    document.getElementById("btn-close-locker").addEventListener("click", () => closeModal("modal-locker"));
    document.getElementById("btn-cancel-locker").addEventListener("click", () => closeModal("modal-locker"));
    document.getElementById("locker-backdrop").addEventListener("click", () => closeModal("modal-locker"));

    // Bulk create
    document.getElementById("bulk-locker-form").addEventListener("submit", submitBulkCreate);
    document.getElementById("btn-bulk-add-locker").addEventListener("click", () => {
      clearFormErrors("bulk");
      document.getElementById("bulk-locker-form").reset();
      document.getElementById("bulk-harian").value = 5000;
      document.getElementById("bulk-mingguan").value = 28000;
      document.getElementById("bulk-prefix").value = "A-";
      document.getElementById("bulk-start").value = 1;
      document.getElementById("bulk-jumlah").value = 5;
      bulkPreview();
      openModal("modal-bulk-locker");
    });
    ["bulk-prefix", "bulk-start", "bulk-jumlah"].forEach((id) => {
      document.getElementById(id).addEventListener("input", bulkPreview);
    });
    document.getElementById("btn-close-bulk").addEventListener("click", () => closeModal("modal-bulk-locker"));
    document.getElementById("btn-cancel-bulk").addEventListener("click", () => closeModal("modal-bulk-locker"));
    document.getElementById("bulk-backdrop").addEventListener("click", () => closeModal("modal-bulk-locker"));

    // Tabel loker: checkbox
    document.getElementById("check-all-lockers").addEventListener("change", (e) => {
      document.querySelectorAll("#lockers-tbody .row-check:not(:disabled)").forEach((cb) => {
        const id = Number(cb.dataset.id);
        if (e.target.checked) state.selectedLockerIds.add(id);
        else state.selectedLockerIds.delete(id);
        cb.checked = e.target.checked;
      });
      updateBulkButtons();
    });

    document.getElementById("lockers-tbody").addEventListener("change", (e) => {
      if (e.target.classList.contains("row-check")) {
        const id = Number(e.target.dataset.id);
        if (e.target.checked) state.selectedLockerIds.add(id);
        else state.selectedLockerIds.delete(id);
        const selectable = Array.from(document.querySelectorAll("#lockers-tbody .row-check:not(:disabled)"));
        document.getElementById("check-all-lockers").checked =
          selectable.length > 0 && selectable.every((checkbox) => checkbox.checked);
        updateBulkButtons();
      }
    });

    document.getElementById("filter-locker-zone").addEventListener("change", () => {
      state.pages.lockers = 1;
      renderLockersTable();
    });
    document.getElementById("btn-bulk-delete").addEventListener("click", bulkDelete);

    document.getElementById("admin-panel").addEventListener("click", (e) => {
      const button = e.target.closest("button[data-pagination-list]");
      if (!button || button.disabled) return;
      const listName = button.dataset.paginationList;
      state.pages[listName] = Number(button.dataset.page);
      renderPage(listName);
    });

    // Tab navigasi blok admin
    const tabsEl = document.getElementById("admin-tabs");
    if (tabsEl) {
      tabsEl.addEventListener("click", (e) => {
        const btn = e.target.closest(".admin-tab");
        if (!btn) return;
        setAdminTab(btn.dataset.target);
      });
    }

    // ESC menutup modal
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      ["modal-reject", "modal-extend", "modal-release", "modal-locker", "modal-bulk-locker"].forEach((id) => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains("hidden")) closeModal(id);
      });
    });
  }

  // ---------- Init ----------

  document.addEventListener("DOMContentLoaded", () => {
    const yearEl = document.getElementById("footer-year");
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    bindEvents();
    checkSession();
  });
})();

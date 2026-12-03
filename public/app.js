(() => {
  "use strict";

  const API_BASE = "../api";

  const state = {
    user: null,
    locations: [],
    lockers: [],
    allLockers: [],
    rentals: [],
    filters: {
      location_id: "",
      status: "",
    },
    pendingLockerId: null,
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
    const num = Number(amount) || 0;
    return "Rp " + num.toLocaleString("id-ID");
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysISO(dateStr, days) {
    if (!dateStr) return "";
    const parts = dateStr.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return "";
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    dt.setDate(dt.getDate() + days);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatDateID(dateStr) {
    if (!dateStr) return "-";
    const parts = String(dateStr).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return escapeHtml(dateStr);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  // Format DATETIME MySQL ("YYYY-MM-DD HH:MM:SS") -> "29 Nov 2026, 14:05"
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

  function isLockerAvailable(status) {
    const s = String(status || "").trim().toLowerCase();
    return s === "kosong" || s === "available" || s === "tersedia";
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3800);
  }

  async function apiFetch(endpoint, options = {}) {
    const fetchOpts = {
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
      ...options,
    };

    const res = await fetch(`${API_BASE}/${endpoint}`, fetchOpts);
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: Gagal memproses respons server.`);
      }
      throw new Error("Respons server bukan JSON yang valid.");
    }

    if (!res.ok || (payload && (payload.success === false || payload.ok === false || payload.status === "error"))) {
      const msg = (payload && (payload.message || payload.error)) || `Permintaan gagal (${res.status})`;
      throw new Error(msg);
    }

    return payload;
  }

  function clearFieldErrors(prefixList) {
    prefixList.forEach((id) => {
      const errEl = document.getElementById(`err-${id}`);
      const inputEl = document.getElementById(id);
      if (errEl) errEl.textContent = "";
      if (inputEl) inputEl.classList.remove("invalid");
    });
  }

  function setFieldError(id, msg) {
    const errEl = document.getElementById(`err-${id}`);
    const inputEl = document.getElementById(id);
    if (errEl) errEl.textContent = msg;
    if (inputEl) inputEl.classList.add("invalid");
  }

  // ---------- Auth & Modals ----------

  function renderAuthUI() {
    const guestActions = document.getElementById("guest-actions");
    const userActions = document.getElementById("user-actions");
    const nameEl = document.getElementById("user-name-display");
    const nimEl = document.getElementById("user-nim-display");
    const rentAuthHint = document.getElementById("rent-auth-hint");
    const rentalsGuest = document.getElementById("rentals-guest");
    const rentalsContainer = document.getElementById("rentals-container");
    const btnRefreshRentals = document.getElementById("btn-refresh-rentals");
    const btnAdminPanel = document.getElementById("btn-admin-panel");

    if (state.user) {
      guestActions.classList.add("hidden");
      userActions.classList.remove("hidden");
      nameEl.textContent = state.user.nama || "Pengguna";
      nimEl.textContent = state.user.nim_nis || state.user.email || "";
      if (btnAdminPanel) {
        btnAdminPanel.classList.toggle("hidden", state.user.role !== "admin");
      }
      rentAuthHint.classList.add("hidden");
      rentalsGuest.classList.add("hidden");
      rentalsContainer.classList.remove("hidden");
      btnRefreshRentals.classList.remove("hidden");
    } else {
      guestActions.classList.remove("hidden");
      userActions.classList.add("hidden");
      nameEl.textContent = "-";
      nimEl.textContent = "-";
      if (btnAdminPanel) {
        btnAdminPanel.classList.add("hidden");
      }
      rentAuthHint.classList.remove("hidden");
      rentalsGuest.classList.remove("hidden");
      rentalsContainer.classList.add("hidden");
      btnRefreshRentals.classList.add("hidden");
    }
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("hidden");
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add("hidden");
  }

  function switchAuthTab(mode, notice = "") {
    const tabLogin = document.getElementById("tab-login");
    const tabRegister = document.getElementById("tab-register");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");
    const titleEl = document.getElementById("auth-modal-title");
    const noticeEl = document.getElementById("auth-modal-notice");

    clearFieldErrors(["login-email", "login-password", "reg-nama", "reg-email", "reg-nim", "reg-password"]);

    if (notice) {
      noticeEl.textContent = notice;
      noticeEl.classList.remove("hidden");
    } else {
      noticeEl.textContent = "";
      noticeEl.classList.add("hidden");
    }

    if (mode === "register") {
      tabLogin.classList.remove("active");
      tabLogin.setAttribute("aria-selected", "false");
      tabRegister.classList.add("active");
      tabRegister.setAttribute("aria-selected", "true");
      loginForm.classList.add("hidden");
      registerForm.classList.remove("hidden");
      titleEl.textContent = "Daftar Akun LockIn";
    } else {
      tabRegister.classList.remove("active");
      tabRegister.setAttribute("aria-selected", "false");
      tabLogin.classList.add("active");
      tabLogin.setAttribute("aria-selected", "true");
      registerForm.classList.add("hidden");
      loginForm.classList.remove("hidden");
      titleEl.textContent = "Masuk ke LockIn";
    }
  }

  function openAuthModal(mode = "login", notice = "") {
    switchAuthTab(mode, notice);
    openModal("auth-modal");
  }

  // ---------- Data Loading ----------

  async function loadMe() {
    try {
      const payload = await apiFetch("auth.php?action=me");
      const data = payload.data || null;
      state.user = data && data.user ? data.user : (data && data.id ? data : null);
    } catch {
      state.user = null;
    }
    renderAuthUI();
  }

  async function loadLocations() {
    const grid = document.getElementById("zones-grid");
    try {
      const payload = await apiFetch("locations.php");
      state.locations = Array.isArray(payload.data) ? payload.data : [];
      renderLocations();
      populateLocationFilter();
      updateHeroStats();
    } catch (err) {
      grid.innerHTML = `<p class="empty-state">Gagal memuat zona lokasi: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function loadLockers() {
    const grid = document.getElementById("lockers-grid");
    const params = new URLSearchParams();
    if (state.filters.location_id) params.set("location_id", state.filters.location_id);
    if (state.filters.status) params.set("status", state.filters.status);
    const qs = params.toString() ? `?${params.toString()}` : "";

    try {
      const payload = await apiFetch(`lockers.php${qs}`);
      state.lockers = Array.isArray(payload.data) ? payload.data : [];
      renderLockers();
    } catch (err) {
      grid.innerHTML = `<p class="empty-state">Gagal memuat daftar loker: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function loadAllAvailableLockers() {
    try {
      const payload = await apiFetch("lockers.php");
      state.allLockers = Array.isArray(payload.data) ? payload.data : [];
      populateRentalLockerSelect();
      updateRentalEstimation();
    } catch {
      state.allLockers = [];
      populateRentalLockerSelect();
    }
  }

  async function loadRentals() {
    if (!state.user) {
      state.rentals = [];
      renderRentals();
      return;
    }
    try {
      const payload = await apiFetch("read.php");
      state.rentals = Array.isArray(payload.data) ? payload.data : [];
      renderRentals();
    } catch (err) {
      showToast(`Gagal memuat riwayat sewa: ${err.message}`, "error");
    }
  }

  async function refreshAllData() {
    await Promise.all([loadLocations(), loadLockers(), loadAllAvailableLockers(), loadRentals()]);
  }

  // ---------- Rendering ----------

  function updateHeroStats() {
    const totalZones = state.locations.length;
    const totalAvailable = state.locations.reduce((acc, z) => acc + (Number(z.tersedia) || 0), 0);
    const totalOccupied = state.locations.reduce((acc, z) => acc + (Number(z.terisi) || 0), 0);

    document.getElementById("stat-total-zones").textContent = String(totalZones);
    document.getElementById("stat-available-lockers").textContent = String(totalAvailable);
    document.getElementById("stat-occupied-lockers").textContent = String(totalOccupied);
  }

  function renderLocations() {
    const grid = document.getElementById("zones-grid");
    const resetBtn = document.getElementById("btn-reset-zone");

    if (state.filters.location_id) {
      resetBtn.classList.remove("hidden");
    } else {
      resetBtn.classList.add("hidden");
    }

    if (!state.locations.length) {
      grid.innerHTML = `<p class="empty-state">Belum ada zona lokasi terdaftar.</p>`;
      return;
    }

    grid.innerHTML = state.locations
      .map((loc) => {
        const idStr = String(loc.id);
        const isActive = state.filters.location_id === idStr;
        const tersedia = Number(loc.tersedia) || 0;
        const total = Number(loc.total_loker) || 0;
        const terisi = Number(loc.terisi) || 0;

        return `
          <article
            class="zone-card ${isActive ? "active" : ""}"
            tabindex="0"
            role="button"
            aria-pressed="${isActive ? "true" : "false"}"
            data-zone-id="${escapeHtml(idStr)}"
          >
            <div>
              <h3>${escapeHtml(loc.nama_zona)}</h3>
              <p>${escapeHtml(loc.deskripsi || "Zona penyimpanan loker kampus.")}</p>
            </div>
            <div class="zone-meta">
              <span class="slot-pill ${tersedia === 0 ? "full" : ""}">
                ${tersedia} dari ${total} kosong
              </span>
              <span class="text-muted">${terisi} terisi</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function populateLocationFilter() {
    const select = document.getElementById("filter-location");
    const current = state.filters.location_id;
    const options = [`<option value="">Semua zona</option>`];
    state.locations.forEach((loc) => {
      options.push(`<option value="${escapeHtml(loc.id)}">${escapeHtml(loc.nama_zona)}</option>`);
    });
    select.innerHTML = options.join("");
    select.value = current;
  }

  function renderLockers() {
    const grid = document.getElementById("lockers-grid");
    const onlyAvailable = state.lockers.filter((l) => isLockerAvailable(l.status));

    if (!onlyAvailable.length) {
      grid.innerHTML = `<p class="empty-state">Tidak ada loker kosong yang sesuai dengan filter saat ini. Loker yang sedang dipesan atau terisi disembunyikan.</p>`;
      return;
    }

    grid.innerHTML = onlyAvailable
      .map((locker) => {
        return `
          <article class="locker-card">
            <div class="locker-top">
              <div>
                <div class="locker-number">${escapeHtml(locker.nomor_loker)}</div>
                <div class="locker-zone">${escapeHtml(locker.nama_zona)}</div>
              </div>
              <span class="badge badge-available">Kosong</span>
            </div>

            <div class="locker-details">
              <div>Ukuran <strong>${escapeHtml(locker.ukuran)}</strong></div>
              <div>Harian <strong>${formatRupiah(locker.tarif_harian)}</strong></div>
              <div>Mingguan <strong>${formatRupiah(locker.tarif_mingguan)}</strong></div>
            </div>

            <div>
              <button type="button" class="btn btn-primary btn-block btn-rent-locker" data-locker-id="${escapeHtml(locker.id)}">Ajukan sewa</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function populateRentalLockerSelect() {
    const select = document.getElementById("rent-locker");
    const prevValue = select.value;
    const available = state.allLockers.filter((l) => isLockerAvailable(l.status));

    const options = [`<option value="">Pilih loker yang tersedia</option>`];
    available.forEach((l) => {
      options.push(
        `<option value="${escapeHtml(l.id)}">${escapeHtml(l.nomor_loker)} — ${escapeHtml(l.nama_zona)} (${escapeHtml(l.ukuran)})</option>`
      );
    });

    select.innerHTML = options.join("");
    if (prevValue && available.some((l) => String(l.id) === String(prevValue))) {
      select.value = prevValue;
    }
  }

  function updateRentalEstimation() {
    const lockerId = document.getElementById("rent-locker").value;
    const paket = document.getElementById("rent-paket").value;
    const durasiRaw = Number(document.getElementById("rent-durasi").value);
    const tanggalMulai = document.getElementById("rent-tanggal").value;

    const locker = state.allLockers.find((l) => String(l.id) === String(lockerId));
    const durasi = Number.isInteger(durasiRaw) && durasiRaw > 0 ? durasiRaw : 0;

    document.getElementById("est-locker").textContent = locker ? locker.nomor_loker : "-";
    document.getElementById("est-zone-size").textContent = locker ? `${locker.nama_zona} (${locker.ukuran})` : "-";

    if (locker) {
      const tarif = paket === "mingguan" ? Number(locker.tarif_mingguan) : Number(locker.tarif_harian);
      const unit = paket === "mingguan" ? "minggu" : "hari";
      document.getElementById("est-rate").textContent = `${formatRupiah(tarif)} / ${unit}`;
      document.getElementById("est-duration").textContent = durasi > 0 ? `${durasi} ${unit}` : "-";

      const totalDays = paket === "mingguan" ? durasi * 7 : durasi;
      const endISO = tanggalMulai && durasi > 0 ? addDaysISO(tanggalMulai, totalDays) : "";

      document.getElementById("est-start-date").textContent = tanggalMulai ? formatDateID(tanggalMulai) : "-";
      document.getElementById("est-end-date").textContent = endISO ? formatDateID(endISO) : "-";
      document.getElementById("est-total-cost").textContent = formatRupiah(tarif * durasi);
    } else {
      document.getElementById("est-rate").textContent = "-";
      document.getElementById("est-duration").textContent = durasi > 0 ? `${durasi} ${paket === "mingguan" ? "minggu" : "hari"}` : "-";
      document.getElementById("est-start-date").textContent = tanggalMulai ? formatDateID(tanggalMulai) : "-";
      document.getElementById("est-end-date").textContent = "-";
      document.getElementById("est-total-cost").textContent = "Rp 0";
    }
  }

  function renderRentals() {
    const tbody = document.getElementById("rentals-tbody");
    const emptyBox = document.getElementById("rentals-empty");
    const tableWrap = document.querySelector(".table-wrap");

    if (!state.user || !state.rentals.length) {
      tbody.innerHTML = "";
      tableWrap.classList.add("hidden");
      emptyBox.classList.remove("hidden");
      return;
    }

    tableWrap.classList.remove("hidden");
    emptyBox.classList.add("hidden");

    tbody.innerHTML = state.rentals
      .map((r) => {
        const overdue = Boolean(r.is_overdue) && Number(r.is_overdue) !== 0;
        const unit = String(r.paket).toLowerCase() === "mingguan" ? "minggu" : "hari";
        const status = String(r.status || "").toLowerCase();
        const isAktif = status === "aktif";
        const isMenunggu = status === "menunggu";
        const isDitolak = status === "ditolak";

        let statusLabel = "Selesai";
        let statusClass = "badge-done";
        if (isAktif) {
          statusLabel = "Aktif";
          statusClass = "badge-active";
        } else if (isMenunggu) {
          statusLabel = "Menunggu";
          statusClass = "badge-pending";
        } else if (isDitolak) {
          statusLabel = "Ditolak";
          statusClass = "badge-rejected";
        }

        const returnedInfo = r.tanggal_dikembalikan
          ? `<small class="text-muted returned-at">Dikembalikan: ${formatDateTimeID(r.tanggal_dikembalikan)}</small>`
          : "";
        const rejectedInfo =
          isDitolak && r.alasan_penolakan
            ? `<small class="text-muted returned-at">Alasan: ${escapeHtml(r.alasan_penolakan)}</small>`
            : "";

        let actionHtml;
        if (isAktif) {
          actionHtml = `
            <button type="button" class="btn btn-outline btn-sm btn-extend-rental" data-rental-id="${escapeHtml(r.id)}">
              Perpanjang
            </button>
            <button type="button" class="btn btn-primary btn-sm btn-return-rental" data-rental-id="${escapeHtml(r.id)}">
              Kembalikan loker
            </button>`;
        } else if (isMenunggu) {
          actionHtml = `
            <button type="button" class="btn btn-danger btn-sm btn-delete-rental" data-rental-id="${escapeHtml(r.id)}">
              Batalkan pengajuan
            </button>`;
        } else {
          actionHtml = `<span class="text-muted history-note">Arsip</span>`;
        }

        return `
          <tr class="${overdue ? "row-overdue" : ""} ${isAktif || isMenunggu ? "" : "row-done"}">
            <td data-label="Loker">
              <strong>${escapeHtml(r.nomor_loker)}</strong><br>
              <small class="text-muted">${escapeHtml(r.ukuran)}</small>
            </td>
            <td data-label="Zona">${escapeHtml(r.nama_zona)}</td>
            <td data-label="Paket & durasi">${escapeHtml(r.paket)} (${escapeHtml(r.jumlah_durasi)} ${unit})</td>
            <td data-label="Periode">
              ${formatDateID(r.tanggal_mulai)} &ndash; ${formatDateID(r.tanggal_selesai)}
            </td>
            <td data-label="Total biaya"><strong>${formatRupiah(r.total_biaya)}</strong></td>
            <td data-label="Status">
              <div class="status-stack">
                <span class="badge ${statusClass}">${statusLabel}</span>
                ${overdue ? `<span class="badge badge-overdue">Lewat waktu</span>` : ""}
                ${returnedInfo}
                ${rejectedInfo}
              </div>
            </td>
            <td data-label="Aksi">
              <div class="row-actions">${actionHtml}</div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // ---------- Actions ----------

  function selectLockerForRental(lockerId) {
    if (!state.user) {
      state.pendingLockerId = String(lockerId);
      openAuthModal("login", "Silakan login terlebih dahulu untuk menyewa loker.");
      return;
    }

    const select = document.getElementById("rent-locker");
    select.value = String(lockerId);
    clearFieldErrors(["rent-locker"]);
    updateRentalEstimation();
    document.getElementById("sewa-loker").scrollIntoView({ behavior: "smooth" });
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    clearFieldErrors(["login-email", "login-password"]);

    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    let valid = true;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("login-email", "Masukkan alamat email yang valid.");
      valid = false;
    }
    if (!password || password.length < 6) {
      setFieldError("login-password", "Password minimal 6 karakter.");
      valid = false;
    }
    if (!valid) return;

    const btn = document.getElementById("btn-submit-login");
    btn.disabled = true;
    try {
      const res = await apiFetch("auth.php?action=login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (res.data?.role === "admin") {
        window.location.href = "admin.html";
        return;
      }
      closeModal("auth-modal");
      document.getElementById("login-form").reset();
      await loadMe();
      await refreshAllData();
      showToast("Login berhasil.", "success");

      if (state.pendingLockerId) {
        const targetId = state.pendingLockerId;
        state.pendingLockerId = null;
        selectLockerForRental(targetId);
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    clearFieldErrors(["reg-nama", "reg-email", "reg-nim", "reg-password"]);

    const nama = document.getElementById("reg-nama").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const nim_nis = document.getElementById("reg-nim").value.trim();
    const password = document.getElementById("reg-password").value;

    let valid = true;
    if (nama.length < 2) {
      setFieldError("reg-nama", "Nama lengkap minimal 2 karakter.");
      valid = false;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("reg-email", "Masukkan alamat email yang valid.");
      valid = false;
    }
    if (nim_nis.length < 3) {
      setFieldError("reg-nim", "NIM / NIS minimal 3 karakter.");
      valid = false;
    }
    if (!password || password.length < 6) {
      setFieldError("reg-password", "Password minimal 6 karakter.");
      valid = false;
    }
    if (!valid) return;

    const btn = document.getElementById("btn-submit-register");
    btn.disabled = true;
    try {
      await apiFetch("auth.php?action=register", {
        method: "POST",
        body: JSON.stringify({ nama, email, nim_nis, password }),
      });
      closeModal("auth-modal");
      document.getElementById("register-form").reset();
      await loadMe();
      await refreshAllData();
      showToast("Registrasi berhasil. Anda telah masuk.", "success");

      if (state.pendingLockerId) {
        const targetId = state.pendingLockerId;
        state.pendingLockerId = null;
        selectLockerForRental(targetId);
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("auth.php?action=logout", { method: "POST" });
      state.user = null;
      state.rentals = [];
      renderAuthUI();
      renderRentals();
      showToast("Anda telah logout.", "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleRentalSubmit(e) {
    e.preventDefault();
    clearFieldErrors(["rent-locker", "rent-paket", "rent-durasi", "rent-tanggal"]);

    if (!state.user) {
      openAuthModal("login", "Silakan login terlebih dahulu untuk menyewa loker.");
      return;
    }

    const locker_id = document.getElementById("rent-locker").value;
    const paket = document.getElementById("rent-paket").value;
    const jumlah_durasi = Number(document.getElementById("rent-durasi").value);
    const tanggal_mulai = document.getElementById("rent-tanggal").value;
    const today = getTodayISO();

    let valid = true;
    if (!locker_id) {
      setFieldError("rent-locker", "Pilih loker yang ingin disewa.");
      valid = false;
    }
    if (!["harian", "mingguan"].includes(paket)) {
      setFieldError("rent-paket", "Paket sewa tidak valid.");
      valid = false;
    }
    if (!Number.isInteger(jumlah_durasi) || jumlah_durasi < 1 || jumlah_durasi > 365) {
      setFieldError("rent-durasi", "Durasi harus bilangan bulat antara 1 sampai 365.");
      valid = false;
    }
    if (!tanggal_mulai || tanggal_mulai < today) {
      setFieldError("rent-tanggal", "Tanggal mulai tidak boleh sebelum hari ini.");
      valid = false;
    }
    if (!valid) return;

    const btn = document.getElementById("btn-submit-rental");
    btn.disabled = true;
    try {
      await apiFetch("create.php", {
        method: "POST",
        body: JSON.stringify({
          locker_id: Number(locker_id),
          paket,
          jumlah_durasi,
          tanggal_mulai,
        }),
      });
      document.getElementById("rental-form").reset();
      document.getElementById("rent-tanggal").value = today;
      document.getElementById("rent-durasi").value = "1";
      await refreshAllData();
      updateRentalEstimation();
      showToast("Penyewaan loker berhasil dibuat!", "success");
      document.getElementById("loker-saya").scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  function openExtendModal(rentalId) {
    const rental = state.rentals.find((r) => String(r.id) === String(rentalId));
    if (!rental) return;

    clearFieldErrors(["extend-durasi"]);
    document.getElementById("extend-rental-id").value = rental.id;
    document.getElementById("extend-locker-label").textContent = `${rental.nomor_loker} (${rental.nama_zona})`;
    document.getElementById("extend-paket-label").textContent = rental.paket;
    document.getElementById("extend-current-end").textContent = formatDateID(rental.tanggal_selesai);
    document.getElementById("extend-unit-label").textContent =
      String(rental.paket).toLowerCase() === "mingguan" ? "minggu" : "hari";
    document.getElementById("extend-durasi").value = "1";
    openModal("extend-modal");
  }

  async function handleExtendSubmit(e) {
    e.preventDefault();
    clearFieldErrors(["extend-durasi"]);

    const id = Number(document.getElementById("extend-rental-id").value);
    const tambah_durasi = Number(document.getElementById("extend-durasi").value);

    if (!Number.isInteger(tambah_durasi) || tambah_durasi < 1 || tambah_durasi > 365) {
      setFieldError("extend-durasi", "Tambahan durasi minimal 1 dan maksimal 365.");
      return;
    }

    const btn = document.getElementById("btn-submit-extend");
    btn.disabled = true;
    try {
      await apiFetch("update.php", {
        method: "POST",
        body: JSON.stringify({ id, tambah_durasi }),
      });
      closeModal("extend-modal");
      await refreshAllData();
      showToast("Masa sewa loker berhasil diperpanjang.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function handleReturnRental(rentalId) {
    const rental = state.rentals.find((r) => String(r.id) === String(rentalId));
    const label = rental ? `${rental.nomor_loker} (${rental.nama_zona})` : "loker ini";
    if (!window.confirm(`Kembalikan kunci ${label}? Sewa akan ditandai selesai dan tersimpan di riwayat.`)) {
      return;
    }

    try {
      await apiFetch("delete.php", {
        method: "POST",
        body: JSON.stringify({ id: Number(rentalId), mode: "return" }),
      });
      await refreshAllData();
      showToast("Loker berhasil dikembalikan. Sewa tercatat selesai di riwayat.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleDeleteRental(rentalId) {
    const rental = state.rentals.find((r) => String(r.id) === String(rentalId));
    const label = rental ? `${rental.nomor_loker} (${rental.nama_zona})` : "loker ini";
    if (!window.confirm(`Hapus permanen riwayat sewa ${label}? Tindakan ini tidak bisa dibatalkan.`)) {
      return;
    }

    try {
      await apiFetch("delete.php", {
        method: "POST",
        body: JSON.stringify({ id: Number(rentalId), mode: "delete" }),
      });
      await refreshAllData();
      showToast("Riwayat sewa berhasil dihapus permanen.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ---------- Event Bindings ----------

  function bindEvents() {
    // Mobile nav toggle
    const navToggle = document.getElementById("nav-toggle");
    const mainNav = document.getElementById("main-nav");
    navToggle.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });
    mainNav.addEventListener("click", (e) => {
      if (e.target.classList.contains("nav-link")) {
        mainNav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });

    // Auth modal triggers
    document.getElementById("btn-open-login").addEventListener("click", () => openAuthModal("login"));
    document.getElementById("btn-open-register").addEventListener("click", () => openAuthModal("register"));
    document.getElementById("btn-inline-login").addEventListener("click", () => openAuthModal("login"));
    document.getElementById("btn-rentals-login").addEventListener("click", () => openAuthModal("login"));
    document.getElementById("btn-logout").addEventListener("click", handleLogout);

    document.getElementById("tab-login").addEventListener("click", () => switchAuthTab("login"));
    document.getElementById("tab-register").addEventListener("click", () => switchAuthTab("register"));

    document.getElementById("login-form").addEventListener("submit", handleLoginSubmit);
    document.getElementById("register-form").addEventListener("submit", handleRegisterSubmit);

    // Close modals
    document.addEventListener("click", (e) => {
      const targetId = e.target.getAttribute("data-close-modal");
      if (targetId) closeModal(targetId);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal("auth-modal");
        closeModal("extend-modal");
      }
    });

    // Zone card click / keyboard filter
    const zonesGrid = document.getElementById("zones-grid");
    zonesGrid.addEventListener("click", (e) => {
      const card = e.target.closest(".zone-card");
      if (!card) return;
      const zoneId = card.getAttribute("data-zone-id") || "";
      state.filters.location_id = state.filters.location_id === zoneId ? "" : zoneId;
      document.getElementById("filter-location").value = state.filters.location_id;
      renderLocations();
      loadLockers();
      document.getElementById("daftar-loker").scrollIntoView({ behavior: "smooth" });
    });
    zonesGrid.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const card = e.target.closest(".zone-card");
        if (card) {
          e.preventDefault();
          card.click();
        }
      }
    });

    document.getElementById("btn-reset-zone").addEventListener("click", () => {
      state.filters.location_id = "";
      document.getElementById("filter-location").value = "";
      renderLocations();
      loadLockers();
    });

    // Locker filters
    document.getElementById("filter-location").addEventListener("change", (e) => {
      state.filters.location_id = e.target.value;
      renderLocations();
      loadLockers();
    });
    document.getElementById("filter-status").addEventListener("change", (e) => {
      state.filters.status = e.target.value;
      loadLockers();
    });
    document.getElementById("btn-clear-filters").addEventListener("click", () => {
      state.filters.location_id = "";
      state.filters.status = "";
      document.getElementById("filter-location").value = "";
      document.getElementById("filter-status").value = "";
      renderLocations();
      loadLockers();
    });

    // Locker "Sewa" button delegation
    document.getElementById("lockers-grid").addEventListener("click", (e) => {
      const btn = e.target.closest(".btn-rent-locker");
      if (!btn) return;
      const lockerId = btn.getAttribute("data-locker-id");
      if (lockerId) selectLockerForRental(lockerId);
    });

    // Real-time rental estimation listeners
    ["rent-locker", "rent-paket", "rent-durasi", "rent-tanggal"].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener("input", updateRentalEstimation);
      el.addEventListener("change", updateRentalEstimation);
    });
    document.getElementById("rental-form").addEventListener("submit", handleRentalSubmit);

    // Rentals table actions
    document.getElementById("btn-refresh-rentals").addEventListener("click", loadRentals);
    document.getElementById("rentals-tbody").addEventListener("click", (e) => {
      const extendBtn = e.target.closest(".btn-extend-rental");
      if (extendBtn) {
        openExtendModal(extendBtn.getAttribute("data-rental-id"));
        return;
      }
      const returnBtn = e.target.closest(".btn-return-rental");
      if (returnBtn) {
        handleReturnRental(returnBtn.getAttribute("data-rental-id"));
        return;
      }
      const deleteBtn = e.target.closest(".btn-delete-rental");
      if (deleteBtn) {
        handleDeleteRental(deleteBtn.getAttribute("data-rental-id"));
      }
    });
    document.getElementById("extend-form").addEventListener("submit", handleExtendSubmit);
  }

  // ---------- Init ----------

  async function init() {
    document.getElementById("footer-year").textContent = String(new Date().getFullYear());
    const today = getTodayISO();
    const dateInput = document.getElementById("rent-tanggal");
    dateInput.value = today;
    dateInput.min = today;

    bindEvents();
    await loadMe();
    await refreshAllData();
    updateRentalEstimation();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

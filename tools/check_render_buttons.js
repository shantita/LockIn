/**
 * Render nyata renderRentals() dari public/app.js dengan DOM stub,
 * untuk membuktikan tombol "Kembalikan Loker" muncul di HTML hasil render.
 *
 * Jalankan: node tools/check_render_buttons.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

// ---------- DOM stub minimal ----------
function makeEl(id) {
  const el = {
    id,
    _html: "",
    textContent: "",
    value: "",
    checked: false,
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      contains(c) { return this._s.has(c); },
      toggle(c) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); },
    },
    addEventListener() {},
    appendChild() {},
    remove() {},
    querySelectorAll() { return []; },
    setAttribute() {},
    getAttribute() { return null; },
    scrollIntoView() {},
    reset() {},
    focus() {},
    closest() { return null; },
    style: {},
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return this._html; },
    set(v) { this._html = v; },
  });
  return el;
}

const els = new Map();
const document = {
  getElementById(id) {
    if (!els.has(id)) els.set(id, makeEl(id));
    return els.get(id);
  },
  querySelector() { return makeEl("_q"); },
  querySelectorAll() { return []; },
  addEventListener() {},
  createElement() { return makeEl("_new"); },
  body: makeEl("body"),
};

const sandbox = {
  document,
  window: { addEventListener() {}, confirm: () => true, location: { hash: "" } },
  fetch: async () => ({ ok: true, status: 200, json: async () => ({ success: true, data: [] }) }),
  console,
  setTimeout,
  clearTimeout,
  URLSearchParams,
  Number,
  String,
  Array,
  Object,
  JSON,
  Date,
  Math,
  Error,
  isNaN,
  parseInt,
  parseFloat,
};
sandbox.globalThis = sandbox;

// ---------- Jalankan app.js ----------
vm.createContext(sandbox);
vm.runInContext(appJs, sandbox, { filename: "app.js" });

// Akses state lewat trik: app.js IIFE, jadi kita re-render manual memakai
// logika yang sama dengan menyuntikkan data lalu memanggil lewat event listener.
// Solusi: baca ulang blok renderRentals dan jalankan terpisah.
const src = appJs;
const start = src.indexOf("function renderRentals()");
const endMarker = "\n  // ---------- Actions ----------";
const end = src.indexOf(endMarker, start);
if (start < 0 || end < 0) {
  console.error("Tidak bisa menemukan blok renderRentals di app.js");
  process.exit(1);
}
const renderFnSrc = src.slice(start, end);

// Helper yang dipakai renderRentals
const helpers = `
function escapeHtml(v) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function formatRupiah(a){ return "Rp " + (Number(a)||0).toLocaleString("id-ID"); }
function formatDateID(d){ if(!d) return "-"; return String(d).slice(0,10); }
function formatDateTimeID(v){ if(!v) return "-"; return String(v).slice(0,16); }
const state = { user: { id: 1 }, rentals: [] };
`;

const cases = [
  { name: "aktif", status: "aktif", expect: ["Kembalikan Loker", "Perpanjang"], forbid: ["Arsip"] },
  { name: "menunggu", status: "menunggu", expect: ["Batalkan Pengajuan"], forbid: ["Kembalikan Loker", "Arsip"] },
  { name: "selesai", status: "selesai", expect: ["Arsip"], forbid: ["Kembalikan Loker", "Perpanjang"] },
  { name: "ditolak", status: "ditolak", expect: ["Arsip"], forbid: ["Kembalikan Loker", "Perpanjang"] },
];

let failed = 0;
for (const c of cases) {
  const rental = {
    id: 7, nomor_loker: "A-01", nama_zona: "Gedung A", ukuran: "Medium",
    paket: "harian", jumlah_durasi: 2, tanggal_mulai: "2026-12-01",
    tanggal_selesai: "2026-12-03", total_biaya: 10000, status: c.status,
    tanggal_dikembalikan: c.status === "selesai" ? "2026-12-02 10:00:00" : null,
    alasan_penolakan: c.status === "ditolak" ? "Loker dikosongkan oleh admin." : null,
    is_overdue: 0,
  };

  const code = `
    ${helpers}
    ${renderFnSrc}
    state.rentals = [${JSON.stringify(rental)}];
    renderRentals();
    document.getElementById("rentals-tbody").innerHTML;
  `;

  const ctx = { document, console };
  vm.createContext(ctx);
  const html = vm.runInContext(code, ctx);

  const ok = c.expect.every((s) => html.includes(s)) && c.forbid.every((s) => !html.includes(s));
  console.log(`${ok ? "[OK]  " : "[FAIL]"} status=${c.name.padEnd(9)} tombol: ${
    c.expect.join(" + ")
  }${ok ? "" : "  <<< TIDAK SESUAI"}`);
  if (!ok) {
    failed += 1;
    console.log("        HTML:", html.replace(/\s+/g, " ").slice(0, 400));
  }
}

console.log("\n" + "=".repeat(44));
console.log(failed === 0 ? "SEMUA STATUS RENDER BENAR" : `${failed} status salah render`);
process.exit(failed ? 1 : 0);

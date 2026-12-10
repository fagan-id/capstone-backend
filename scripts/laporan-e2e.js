/**
 * Menyusun e2e-results/hasil.json (reporter JSON Playwright) menjadi docs/laporan-e2e.pdf.
 * Rancangan: docs/superpowers/specs/2026-12-10-e2e-playwright-design.md, bagian "Isi PDF".
 */

import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pdfmake from "pdfmake";

const require = createRequire(import.meta.url);
const DIR_FONT = path.join(path.dirname(require.resolve("pdfmake/package.json")), "fonts", "Roboto");
pdfmake.addFonts({
  Roboto: {
    normal: path.join(DIR_FONT, "Roboto-Regular.ttf"),
    bold: path.join(DIR_FONT, "Roboto-Medium.ttf"),
    italics: path.join(DIR_FONT, "Roboto-Italic.ttf"),
    bolditalics: path.join(DIR_FONT, "Roboto-MediumItalic.ttf")
  }
});
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((p) => path.resolve(p).startsWith(DIR_FONT));

const STATUS = { passed: "lulus", skipped: "dilewati" };
const LABEL = { lulus: "Lulus", gagal: "Gagal", dilewati: "Dilewati" };
// Pesan error Playwright memuat kode warna terminal, dan bisa memuat header/body berisi token.
const bersihkan = (teks) =>
  (teks ?? "")
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/Bearer\s+[\w.-]+/g, "Bearer ***")
    .replace(/"token"\s*:\s*"[^"]*"/g, '"token":"***"')
    .trim();

/** Semua spec dalam suite dan suite turunannya, berurutan. */
const semuaSpec = (suites = []) => suites.flatMap((s) => [...(s.specs ?? []), ...semuaSpec(s.suites)]);

/**
 * @param {object} json hasil reporter JSON Playwright
 */
export function ringkasHasil(json) {
  const skenario = semuaSpec(json.suites).flatMap((spec) =>
    (spec.tests ?? []).map((t) => {
      const hasil = t.results?.at(-1) ?? { status: "skipped", duration: 0, steps: [] };
      const langkah = (hasil.steps ?? []).map((s) => ({
        judul: s.title,
        status: s.error ? "gagal" : "lulus",
        durasi_ms: Math.round(s.duration),
        ...(s.error ? { error: bersihkan(s.error.message) } : {})
      }));
      const status = STATUS[hasil.status] ?? "gagal";
      const item = { judul: spec.title, file: spec.file, status, durasi_ms: Math.round(hasil.duration), langkah };
      // Test bisa gagal di luar test.step (misal timeout); pesannya tetap dicatat.
      if (status === "gagal") item.error = bersihkan(hasil.error?.message ?? hasil.errors?.[0]?.message) || `Status: ${hasil.status}`;
      return item;
    })
  );
  // Error di luar test (globalSetup/webServer gagal): suites kosong, pesan hanya ada di json.errors.
  const errorGlobal = (json.errors ?? []).map((e) => bersihkan(e.message)).filter(Boolean);
  const hitung = (st) => skenario.filter((s) => s.status === st).length;
  return {
    skenario,
    errorGlobal,
    total: {
      skenario: skenario.length,
      langkah: skenario.reduce((n, s) => n + s.langkah.length, 0),
      lulus: hitung("lulus"),
      gagal: hitung("gagal") + errorGlobal.length,
      dilewati: hitung("dilewati"),
      durasi_ms: Math.round(json.stats?.duration ?? skenario.reduce((n, s) => n + s.durasi_ms, 0))
    }
  };
}

const detik = (ms) => `${(ms / 1000).toFixed(2)} detik`;

const waktuWib = (tanggal) =>
  new Date(tanggal).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "medium", timeZone: "Asia/Jakarta" }) + " WIB";

const tabel = (widths, header, baris) => ({
  table: { headerRows: 1, widths, body: [header.map((h) => ({ text: h, bold: true })), ...baris] },
  layout: "lightHorizontalLines",
  margin: [0, 4, 0, 8]
});

const judul = (text) => ({ text, style: "judulBagian" });

const duaKolom = (baris) => ({ table: { widths: [150, "*"], body: baris.map(([k, v]) => [k, String(v ?? "-")]) }, layout: "noBorders" });

/** Daftar kegagalan: error global, langkah gagal, atau error test bila tidak ada langkah yang gagal. */
function kegagalan(skenario, errorGlobal = []) {
  return [
    ...errorGlobal.map((e) => ["(global)", "-", e]),
    ...skenario
      .filter((s) => s.status === "gagal")
      .flatMap((s) => {
        const langkah = s.langkah.filter((l) => l.status === "gagal");
        return langkah.length ? langkah.map((l) => [s.judul, l.judul, l.error]) : [[s.judul, "(di luar langkah)", s.error]];
      })
  ];
}

/**
 * docDefinition pdfmake.
 * @param {ReturnType<typeof ringkasHasil>} ringkasan
 * @param {{ tanggal, commit, pesanCommit, branch, node, playwright, database, baseURL }} meta
 */
export function susunDokumen({ skenario, total, errorGlobal }, meta) {
  const gagal = kegagalan(skenario, errorGlobal);
  const content = [
    { text: "Laporan Pengujian End-to-End", style: "judul", margin: [0, 200, 0, 8] },
    { text: "Capstone Backend: API Skrining Perkembangan Anak", fontSize: 13 },
    { text: `Diuji ${waktuWib(meta.tanggal)}`, margin: [0, 8, 0, 0] },
    { text: "Playwright Test (API testing, tanpa browser)", pageBreak: "after" },

    judul("2. Identitas Pengujian"),
    duaKolom([
      ["Commit", `${meta.commit} (${meta.pesanCommit})`],
      ["Branch", meta.branch],
      ["Versi Node", meta.node],
      ["Versi Playwright", meta.playwright],
      ["Database", meta.database],
      ["URL Server", meta.baseURL]
    ]),

    judul("3. Ringkasan"),
    duaKolom([
      ["Total Skenario", total.skenario],
      ["Total Langkah", total.langkah],
      ["Lulus", total.lulus],
      ["Gagal", total.gagal],
      ["Dilewati", total.dilewati],
      ["Durasi Total", detik(total.durasi_ms)]
    ]),

    judul("4. Skenario per File"),
    tabel(
      ["*", "*", 45, 55, 65],
      ["File", "Skenario", "Langkah", "Status", "Durasi"],
      skenario.map((s) => [s.file, s.judul, String(s.langkah.length), LABEL[s.status], detik(s.durasi_ms)])
    ),

    judul("5. Rincian per Skenario"),
    ...skenario.flatMap((s) => [
      { text: `${s.file}: ${s.judul} (${LABEL[s.status]})`, bold: true, margin: [0, 6, 0, 0] },
      s.langkah.length
        ? tabel(
            ["*", 55, 65],
            ["Langkah", "Status", "Durasi"],
            s.langkah.map((l) => [l.judul, LABEL[l.status], detik(l.durasi_ms)])
          )
        : { text: "Tidak ada langkah yang dijalankan.", italics: true, margin: [0, 2, 0, 8] }
    ]),

    judul("6. Daftar Kegagalan"),
    gagal.length
      ? tabel([110, 150, "*"], ["Skenario", "Langkah", "Pesan Error"], gagal.map(([s, l, e]) => [s, l, { text: e, fontSize: 8 }]))
      : { text: "Tidak ada kegagalan." },

    judul("7. Catatan"),
    {
      ul: [
        "Database di-reset (prisma migrate reset --force) lalu di-seed sebelum dan sesudah pengujian.",
        "Data yang dipakai adalah data seed, ditambah data yang dibuat oleh skenario pengujian itu sendiri.",
        "Server dijalankan sebagai proses terpisah dengan npm start."
      ]
    }
  ];

  return {
    pageSize: "A4",
    pageMargins: [40, 40, 40, 50],
    content,
    defaultStyle: { font: "Roboto", fontSize: 9 },
    styles: { judul: { fontSize: 20, bold: true }, judulBagian: { fontSize: 12, bold: true, margin: [0, 12, 0, 4] } },
    footer: (halaman, totalHalaman) => ({ text: `Halaman ${halaman} dari ${totalHalaman}`, alignment: "right", fontSize: 8, margin: [40, 15, 40, 0] })
  };
}

const git = (args) => {
  try {
    return execSync(`git ${args}`, { encoding: "utf8" }).trim();
  } catch {
    return "-";
  }
};

async function main() {
  const json = JSON.parse(readFileSync("e2e-results/hasil.json", "utf8"));
  const { config } = await import("../src/config/index.js");
  const meta = {
    tanggal: json.stats?.startTime ?? new Date(),
    commit: git("rev-parse --short HEAD"),
    pesanCommit: git("log -1 --pretty=%s"),
    branch: git("branch --show-current"),
    node: process.version,
    playwright: json.config?.version ?? "-",
    database: config.db.name,
    baseURL: `http://127.0.0.1:${config.port}`
  };
  const ringkasan = ringkasHasil(json);
  writeFileSync("docs/laporan-e2e.pdf", await pdfmake.createPdf(susunDokumen(ringkasan, meta)).getBuffer());
  const t = ringkasan.total;
  console.log(`Laporan ditulis ke docs/laporan-e2e.pdf (${t.lulus} lulus, ${t.gagal} gagal, ${t.dilewati} dilewati).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

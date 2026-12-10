import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ringkasHasil, susunDokumen } from "../scripts/laporan-e2e.js";

const json = JSON.parse(readFileSync(new URL("./fixtures/playwright-hasil.json", import.meta.url), "utf8"));
const meta = {
  tanggal: new Date("2026-12-10T13:11:55Z"),
  commit: "abc1234",
  pesanCommit: "feat: e2e",
  branch: "main",
  node: "v22.12.0",
  playwright: "1.65.2",
  database: "capstone_dev",
  baseURL: "http://127.0.0.1:5000"
};

test("ringkasHasil menghitung total dari suite bersarang", () => {
  const { total, skenario } = ringkasHasil(json);
  const { durasi_ms, ...sisa } = total;
  assert.deepEqual(sisa, { skenario: 3, langkah: 3, lulus: 1, gagal: 1, dilewati: 1 });
  assert.equal(durasi_ms, 301);
  assert.deepEqual(
    skenario.map((s) => [s.file, s.status]),
    [
      ["01-contoh.spec.js", "lulus"],
      ["02-gagal.spec.js", "gagal"],
      ["02-gagal.spec.js", "dilewati"]
    ]
  );
});

test("ringkasHasil menyimpan pesan error langkah gagal", () => {
  const gagal = ringkasHasil(json).skenario[1];
  assert.deepEqual(gagal.langkah, [
    { judul: "GET /api/super-admin/dashboard: 4 kartu KPI", status: "gagal", durasi_ms: 30, error: "expected 200, got 500" }
  ]);
});

test("susunDokumen memuat commit, ringkasan, dan daftar kegagalan", () => {
  const teks = JSON.stringify(susunDokumen(ringkasHasil(json), meta));
  assert.ok(teks.includes("abc1234"));
  assert.ok(teks.includes("expected 200, got 500"));
  assert.ok(teks.includes("Daftar Kegagalan"));
  assert.ok(!teks.includes("Tidak ada kegagalan"));
});

test("ringkasHasil menghitung error global (setup/webServer gagal) sebagai kegagalan", () => {
  const rusak = { ...json, suites: [], errors: [{ message: "\x1b[31mError: Command failed: npx prisma migrate reset\x1b[39m" }] };
  const ringkasan = ringkasHasil(rusak);
  assert.equal(ringkasan.total.gagal, 1);
  const teks = JSON.stringify(susunDokumen(ringkasan, meta));
  assert.ok(teks.includes("(global)"));
  assert.ok(teks.includes("Error: Command failed: npx prisma migrate reset"));
  assert.ok(!teks.includes("Tidak ada kegagalan"));
});

test("pesan error di PDF menyamarkan token", () => {
  const bocor = structuredClone(json);
  const langkah = bocor.suites[1].suites[0].specs[0].tests[0].results[0].steps[0];
  langkah.error.message = 'authorization: Bearer eyJhbGci.eyJzdWIi.c2ln body {"token":"eyJabc.def.ghi"}';
  const pesan = ringkasHasil(bocor).skenario[1].langkah[0].error;
  assert.ok(!pesan.includes("eyJ"));
  assert.ok(pesan.includes("Bearer ***"));
});

test('susunDokumen menulis "Tidak ada kegagalan" bila semua lulus', () => {
  const lulus = { ...json, suites: [json.suites[0]] };
  const teks = JSON.stringify(susunDokumen(ringkasHasil(lulus), meta));
  assert.ok(teks.includes("Tidak ada kegagalan"));
});

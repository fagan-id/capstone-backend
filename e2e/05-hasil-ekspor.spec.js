import { test, expect } from "@playwright/test";
import { AKUN, SESI_E2E, auth, harapSukses, login } from "./helpers.js";

test.describe.configure({ mode: "serial" });

const RAKA = "Raka E2E";
const SALSA = "Salsa E2E";

test.describe("05 Hasil dan Ekspor Sekolah", () => {
  let h;
  let sesi;
  let idRaka;
  let idSalsa;

  test.beforeAll(async ({ request }) => {
    h = auth(await login(request, AKUN.sekolah));
  });

  test("daftar dan detail hasil", async ({ request }) => {
    await test.step(`GET /api/sekolah/sesi?search=${SESI_E2E}: sesi dari file 04 ditemukan`, async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/sesi?search=${encodeURIComponent(SESI_E2E)}`, h));
      sesi = body.data.find((s) => s.nama === SESI_E2E);
      expect(sesi, `sesi "${SESI_E2E}" tidak ditemukan`).toBeTruthy();
    });

    await test.step("GET /api/sekolah/sesi/:id/hasil: dua hasil selesai", async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/sesi/${sesi.id}/hasil`, h));
      expect(body.pagination.total).toBe(2);
      idRaka = body.data.items.find((i) => i.siswa.nama === RAKA)?.id;
      idSalsa = body.data.items.find((i) => i.siswa.nama === SALSA)?.id;
      expect(idRaka).toBeTruthy();
      expect(idSalsa).toBeTruthy();
    });

    await test.step("GET /api/sekolah/sesi/:id/hasil?tahap=level_1_dan_2: hanya Raka", async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/sesi/${sesi.id}/hasil?tahap=level_1_dan_2`, h));
      expect(body.data.items.map((i) => i.siswa.nama)).toEqual([RAKA]);
    });

    await test.step("GET /api/sekolah/sesi/:id/hasil?tahap=level_1: hanya Salsa", async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/sesi/${sesi.id}/hasil?tahap=level_1`, h));
      expect(body.data.items.map((i) => i.siswa.nama)).toEqual([SALSA]);
    });

    await test.step("GET /api/sekolah/hasil/:id: detail Raka perlu tindak lanjut", async () => {
      const { data } = await harapSukses(await request.get(`/api/sekolah/hasil/${idRaka}`, h));
      expect(data.perlu_tindak_lanjut).toBe(true);
      expect(data.teks_level_1.rekomendasi).toBeTruthy();
      expect(data.responden.nomor_wa).toMatch(/^62/);
      expect(data.hasil_tes.length).toBeGreaterThanOrEqual(1);
      expect(data.hasil_kategori.some((k) => k.terindikasi && /Inatensi/.test(k.kategori.nama))).toBe(true);
    });

    await test.step("GET /api/sekolah/hasil/:id: detail Salsa tanpa tindak lanjut", async () => {
      const { data } = await harapSukses(await request.get(`/api/sekolah/hasil/${idSalsa}`, h));
      expect(data.perlu_tindak_lanjut).toBe(false);
      expect(data.teks_level_1.rekomendasi).toBeNull();
    });
  });

  test("ekspor hasil", async ({ request }) => {
    await test.step("GET /api/sekolah/hasil/:id/ekspor: PDF satu anak", async () => {
      const res = await request.get(`/api/sekolah/hasil/${idRaka}/ekspor`, h);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/pdf");
      expect((await res.body()).subarray(0, 4).toString()).toBe("%PDF");
    });

    await test.step("POST /api/sekolah/sesi/:id/hasil/ekspor: ZIP satu sesi", async () => {
      const res = await request.post(`/api/sekolah/sesi/${sesi.id}/hasil/ekspor`, { ...h, data: {} });
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/zip");
      expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
    });

    await test.step("POST /api/sekolah/sesi/ekspor: ZIP banyak sesi", async () => {
      const res = await request.post("/api/sekolah/sesi/ekspor", { ...h, data: { sesi_ids: [sesi.id] } });
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/zip");
      expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
    });
  });

  test("hapus ditolak lalu akhiri sesi", async ({ request }) => {
    await test.step("DELETE /api/sekolah/sesi/:id: sesi berpeserta ditolak 409", async () => {
      const res = await request.delete(`/api/sekolah/sesi/${sesi.id}`, h);
      expect(res.status()).toBe(409);
      expect((await res.json()).message).toMatch(/peserta/);
    });

    await test.step("POST /api/sekolah/sesi/:id/akhiri: status menjadi selesai", async () => {
      const body = await harapSukses(await request.post(`/api/sekolah/sesi/${sesi.id}/akhiri`, h));
      expect(body.data.status).toBe("selesai");
    });

    await test.step("POST /api/public/skrining/sesi/validasi: kode sesi yang diakhiri ditolak 400", async () => {
      const res = await request.post("/api/public/skrining/sesi/validasi", { data: { kode: sesi.kode } });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toMatch(/sudah ditutup/);
    });
  });
});

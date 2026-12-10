import { test, expect } from "@playwright/test";
import { AKUN, KODE_SEED, SESI_E2E, auth, harapSukses, login } from "./helpers.js";

test.describe.configure({ mode: "serial" });

const RAKA = "Raka E2E";
const KELAS = "5E2E";

test.describe("06 Monitoring Super Admin", () => {
  let h;
  let idSekolah;
  let sesi;
  let idRaka;

  test.beforeAll(async ({ request }) => {
    h = auth(await login(request, AKUN.superAdmin));
  });

  test("sesi dan detail siswa", async ({ request }) => {
    await test.step("GET /api/super-admin/sekolah?search=SD Demo: sekolah demo ditemukan", async () => {
      const body = await harapSukses(
        await request.get(`/api/super-admin/sekolah?search=${encodeURIComponent("SD Demo")}`, h)
      );
      idSekolah = body.data.find((s) => s.nama === "SD Demo")?.id;
      expect(idSekolah, "sekolah \"SD Demo\" tidak ditemukan").toBeTruthy();
    });

    await test.step("GET /api/super-admin/sekolah/:id/sesi?search=E2E: dua peserta selesai", async () => {
      const body = await harapSukses(await request.get(`/api/super-admin/sekolah/${idSekolah}/sesi?search=E2E`, h));
      sesi = body.data.items.find((s) => s.nama === SESI_E2E);
      expect(sesi, `sesi "${SESI_E2E}" tidak ditemukan`).toBeTruthy();
      expect(sesi.jumlah_peserta).toBe(2);
      expect(sesi.jumlah_selesai).toBe(2);
    });

    await test.step("GET /api/super-admin/sekolah/:id/sesi/:sessionId: ringkasan Level 1 dan 2", async () => {
      const { data } = await harapSukses(
        await request.get(`/api/super-admin/sekolah/${idSekolah}/sesi/${sesi.id}`, h)
      );
      expect(data.ringkasan.level_1.perlu_tindak_lanjut).toBe(1);
      expect(data.ringkasan.level_2.total_selesai).toBeGreaterThanOrEqual(1);
      expect(data.kelas_tersedia.map((k) => k.nama)).toContain(KELAS);
      idRaka = data.items.find((i) => i.siswa.nama === RAKA)?.siswa.id;
      expect(idRaka).toBeTruthy();
    });

    await test.step("GET /api/super-admin/sekolah/:id/sesi/:sessionId/siswa/:studentId: tanpa data orang tua dan rekomendasi", async () => {
      const { data } = await harapSukses(
        await request.get(`/api/super-admin/sekolah/${idSekolah}/sesi/${sesi.id}/siswa/${idRaka}`, h)
      );
      expect(data.perlu_tindak_lanjut).toBe(true);
      expect(data.responden).toBeUndefined();
      expect(data.kesimpulan).toBeUndefined();
      expect(data.teks_level_1.arti).toBeTruthy();
      expect(data.teks_level_1.rekomendasi).toBeUndefined();
      expect(data.hasil_kategori.length).toBeGreaterThan(0);
      for (const k of data.hasil_kategori) expect(k.rekomendasi).toBeUndefined();
      expect(data.hasil_tes.length).toBeGreaterThan(0);
      for (const t of data.hasil_tes) expect(t.rekomendasi_hasil).toBeUndefined();
    });
  });

  test("ekspor hasil", async ({ request }) => {
    await test.step("POST /api/super-admin/hasil/export: CSV dengan BOM dan header", async () => {
      const res = await request.post("/api/super-admin/hasil/export", { ...h, data: { sessionIds: [sesi.id] } });
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/csv");
      const isi = await res.body();
      expect([...isi.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(isi.subarray(3).toString("utf8").startsWith("Sekolah,NPSN,Sesi")).toBe(true);
    });

    await test.step("POST /api/super-admin/hasil/export format json: dua baris", async () => {
      const body = await harapSukses(
        await request.post("/api/super-admin/hasil/export", { ...h, data: { sessionIds: [sesi.id], format: "json" } })
      );
      expect(body.data.total_baris).toBe(2);
    });

    await test.step("POST /api/super-admin/hasil/export: id sesi 999999 ditolak 404", async () => {
      const res = await request.post("/api/super-admin/hasil/export", { ...h, data: { sessionIds: [sesi.id, 999999] } });
      expect(res.status()).toBe(404);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.message).toMatch(/999999/);
    });
  });

  test("akhiri sesi seed", async ({ request }) => {
    let idSeed;

    await test.step(`GET /api/super-admin/sekolah/:id/sesi?search=${KODE_SEED}: sesi seed ditemukan`, async () => {
      const body = await harapSukses(
        await request.get(`/api/super-admin/sekolah/${idSekolah}/sesi?search=${KODE_SEED}`, h)
      );
      idSeed = body.data.items.find((s) => s.kode === KODE_SEED)?.id;
      expect(idSeed, `sesi ${KODE_SEED} tidak ditemukan`).toBeTruthy();
    });

    await test.step("POST /api/super-admin/sesi/:id/akhiri: status menjadi selesai", async () => {
      const body = await harapSukses(await request.post(`/api/super-admin/sesi/${idSeed}/akhiri`, h));
      expect(body.data.status).toBe("selesai");
    });
  });
});

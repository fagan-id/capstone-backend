import { test, expect } from "@playwright/test";
import { AKUN, auth, harapSukses, login, passwordSeed } from "./helpers.js";

test.describe.configure({ mode: "serial" });

test.describe("02 Super Admin", () => {
  let h;

  test.beforeAll(async ({ request }) => {
    h = auth(await login(request, AKUN.superAdmin));
  });

  test("dashboard dan wilayah", async ({ request }) => {
    await test.step("GET /api/super-admin/dashboard: 4 kartu KPI", async () => {
      const body = await harapSukses(await request.get("/api/super-admin/dashboard", h));
      expect(body.data.kpi_cards).toHaveLength(4);
    });

    await test.step("GET /api/super-admin/dashboard/stats: total sekolah minimal 1", async () => {
      const body = await harapSukses(await request.get("/api/super-admin/dashboard/stats", h));
      expect(body.data.statistik.total_sekolah).toBeGreaterThanOrEqual(1);
    });

    await test.step("GET /api/super-admin/dashboard/activities?limit=5: daftar aktivitas", async () => {
      const body = await harapSukses(await request.get("/api/super-admin/dashboard/activities?limit=5", h));
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.pagination.limit).toBe(5);
    });

    let provinsi;
    let kabupaten;

    await test.step("GET /api/regions/provinces: daftar provinsi", async () => {
      const body = await harapSukses(await request.get("/api/regions/provinces"));
      expect(body.data.length).toBeGreaterThan(0);
      provinsi = body.data[0];
    });

    await test.step("GET /api/regions/regencies?provinceId=: kabupaten/kota provinsi pertama", async () => {
      const body = await harapSukses(await request.get(`/api/regions/regencies?provinceId=${provinsi.id}`));
      expect(body.data.length).toBeGreaterThan(0);
      kabupaten = body.data[0];
    });

    await test.step("GET /api/regions/districts?regencyId=: kecamatan kabupaten pertama", async () => {
      const body = await harapSukses(await request.get(`/api/regions/districts?regencyId=${kabupaten.id}`));
      expect(body.data.length).toBeGreaterThan(0);
    });

    await test.step("GET /api/regions/regencies?provinceId=99999: provinsi tidak ada 404", async () => {
      const res = await request.get("/api/regions/regencies?provinceId=99999");
      expect(res.status()).toBe(404);
      expect((await res.json()).success).toBe(false);
    });
  });

  test("kelola sekolah", async ({ request }) => {
    const wilayah = {};

    await test.step("GET /api/super-admin/sekolah: daftar sekolah", async () => {
      const body = await harapSukses(await request.get("/api/super-admin/sekolah", h));
      expect(body.pagination.total).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(body.data)).toBe(true);

      const prov = (await harapSukses(await request.get("/api/regions/provinces"))).data[0];
      const kab = (await harapSukses(await request.get(`/api/regions/regencies?provinceId=${prov.id}`))).data[0];
      const kec = (await harapSukses(await request.get(`/api/regions/districts?regencyId=${kab.id}`))).data[0];
      Object.assign(wilayah, { provinsi: prov.name, kabupaten_kota: kab.name, kecamatan: kec.name });
    });

    // Awalan 9 supaya tidak bentrok dengan NPSN seed (00000001, dst.).
    const npsn = `9${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    const nama = `SD Uji E2E ${npsn}`;
    const dataSekolah = () => ({
      nama,
      npsn,
      alamat: "Jl. Uji E2E No. 1",
      ...wilayah,
      email: `e2e_${npsn}@uji.sch.id`,
      password: passwordSeed()
    });
    let idSekolah;

    await test.step("POST /api/super-admin/sekolah: tambah sekolah uji", async () => {
      const body = await harapSukses(await request.post("/api/super-admin/sekolah", { ...h, data: dataSekolah() }), 201);
      expect(body.data.npsn).toBe(npsn);
      expect(body.data.password_hash).toBeUndefined();
      idSekolah = body.data.id;
    });

    await test.step("GET /api/super-admin/sekolah/:id: detail sekolah uji", async () => {
      const body = await harapSukses(await request.get(`/api/super-admin/sekolah/${idSekolah}`, h));
      expect(body.data.nama).toBe(nama);
    });

    await test.step("PATCH /api/super-admin/sekolah/:id: nonaktifkan sekolah uji", async () => {
      const body = await harapSukses(
        await request.patch(`/api/super-admin/sekolah/${idSekolah}`, { ...h, data: { aktif: false } })
      );
      expect(body.data.aktif).toBe(false);
      const ulang = await harapSukses(await request.get(`/api/super-admin/sekolah/${idSekolah}`, h));
      expect(ulang.data.aktif).toBe(false);
    });

    await test.step("POST /api/super-admin/sekolah: NPSN ganda ditolak 409", async () => {
      const res = await request.post("/api/super-admin/sekolah", {
        ...h,
        data: { ...dataSekolah(), email: `e2e_${npsn}_2@uji.sch.id` }
      });
      expect(res.status()).toBe(409);
      expect((await res.json()).message).toMatch(/NPSN/);
    });

    await test.step("DELETE /api/super-admin/sekolah/:id: hapus sekolah tanpa sesi", async () => {
      const body = await harapSukses(await request.delete(`/api/super-admin/sekolah/${idSekolah}`, h));
      expect(body.data.id).toBe(idSekolah);
      expect((await request.get(`/api/super-admin/sekolah/${idSekolah}`, h)).status()).toBe(404);
    });

    await test.step("DELETE /api/super-admin/sekolah/:id: sekolah demo bersesi ditolak 409", async () => {
      const daftar = await harapSukses(
        await request.get(`/api/super-admin/sekolah?search=${encodeURIComponent("SD Demo")}`, h)
      );
      const demo = daftar.data.find((s) => s.nama === "SD Demo");
      expect(demo).toBeTruthy();

      const res = await request.delete(`/api/super-admin/sekolah/${demo.id}`, h);
      expect(res.status()).toBe(409);
      expect((await res.json()).message).toMatch(/Nonaktifkan/);
    });
  });

  test("tes skrining", async ({ request }) => {
    let idLevel1;
    let idDomain;
    const dasar = "/api/super-admin/tes-skrining";

    await test.step("GET /api/super-admin/tes-skrining?level=1: tes Level 1", async () => {
      const body = await harapSukses(await request.get(`${dasar}?level=1`, h));
      const tes = body.data.find((t) => t.level === 1);
      expect(tes).toBeTruthy();
      idLevel1 = tes.id;
    });

    await test.step("GET /api/super-admin/tes-skrining/kategori: 12 domain", async () => {
      const body = await harapSukses(await request.get(`${dasar}/kategori`, h));
      expect(body.data).toHaveLength(12);
    });

    await test.step("GET /api/super-admin/tes-skrining/:id: overview tes Level 1", async () => {
      const body = await harapSukses(await request.get(`${dasar}/${idLevel1}`, h));
      expect(body.data.level).toBe(1);
      expect(body.data.jumlah_pertanyaan).toBeGreaterThan(0);
    });

    await test.step("GET /api/super-admin/tes-skrining/:id/pertanyaan: daftar pertanyaan", async () => {
      const body = await harapSukses(await request.get(`${dasar}/${idLevel1}/pertanyaan`, h));
      expect(body.data.length).toBeGreaterThan(0);
    });

    await test.step("GET /api/super-admin/tes-skrining/:id/pemetaan: pemetaan domain", async () => {
      const body = await harapSukses(await request.get(`${dasar}/${idLevel1}/pemetaan`, h));
      expect(body.data.length).toBeGreaterThan(0);
    });

    await test.step("GET /api/super-admin/tes-skrining/:id/penilaian: aturan per domain", async () => {
      const body = await harapSukses(await request.get(`${dasar}/${idLevel1}/penilaian`, h));
      expect(body.data.aturan.length).toBeGreaterThan(0);
      idDomain = body.data.aturan[0].domain_id;
    });

    await test.step("GET /api/super-admin/tes-skrining/:id/interpretasi: interpretasi per domain", async () => {
      const body = await harapSukses(await request.get(`${dasar}/${idLevel1}/interpretasi`, h));
      expect(body.data.items.length).toBeGreaterThan(0);
    });

    await test.step("DELETE /api/super-admin/tes-skrining/:id: tes yang dipakai sesi ditolak 400", async () => {
      const res = await request.delete(`${dasar}/${idLevel1}`, h);
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toMatch(/Nonaktifkan/);
    });

    await test.step("PATCH /api/super-admin/tes-skrining/:id/penilaian/:idDomain: nilai_pemicu saja ditolak 400", async () => {
      const res = await request.patch(`${dasar}/${idLevel1}/penilaian/${idDomain}`, {
        ...h,
        data: { nilai_pemicu: ["Tidak"] }
      });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toMatch(/ambang_batas atau kondisi_pemicu/);
    });

    await test.step("POST /api/super-admin/tes-skrining/:id/pertanyaan: skor null pada Level 1 ditolak 400", async () => {
      const res = await request.post(`${dasar}/${idLevel1}/pertanyaan`, {
        ...h,
        data: {
          teks: "Pertanyaan uji E2E",
          kategori_asesmen_id: idDomain,
          opsi_jawaban: [
            { label: "A", teks: "Tidak tahu", skor: null },
            { label: "B", teks: "Sering", skor: 2 }
          ]
        }
      });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toMatch(/wajib berupa angka pada tes Level 1/);
    });
  });
});

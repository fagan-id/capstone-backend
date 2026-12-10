import { test, expect } from "@playwright/test";
import { AKUN, SESI_E2E, auth, harapSukses, login } from "./helpers.js";

test.describe.configure({ mode: "serial" });

const PUB = "/api/public/skrining";
const RAKA = "Raka E2E";
const SALSA = "Salsa E2E";

/** Alur orang tua sampai submit Level 1. `pilih(butir)` mengembalikan opsi yang dijawab. */
async function isiLevel1(request, kode, namaSiswa, pilih) {
  let siswaId;
  let token;
  let pertanyaan;

  await test.step(`POST ${PUB}/sesi/validasi: kode ${kode} aktif`, async () => {
    const body = await harapSukses(await request.post(`${PUB}/sesi/validasi`, { data: { kode } }));
    expect(body.data.kode).toBe(kode);
    expect(body.data.status).toBe("aktif");
  });

  // Pencarian publik hanya mencocokkan nama (contains), jadi pilih nama yang persis sama.
  await test.step(`GET ${PUB}/sesi/:kode/siswa?search=${namaSiswa}: siswa ditemukan`, async () => {
    const body = await harapSukses(
      await request.get(`${PUB}/sesi/${kode}/siswa?search=${encodeURIComponent(namaSiswa)}`)
    );
    const siswa = body.data.find((s) => s.nama === namaSiswa);
    expect(siswa, `${namaSiswa} tidak ada di hasil pencarian`).toBeTruthy();
    siswaId = siswa.id;
  });

  await test.step(`GET ${PUB}/sesi/:kode/siswa/:id: konfirmasi ${namaSiswa}`, async () => {
    const body = await harapSukses(await request.get(`${PUB}/sesi/${kode}/siswa/${siswaId}`));
    expect(body.data.nama).toBe(namaSiswa);
    expect(body.data.status_percobaan).toBe("belum_mulai");
  });

  await test.step(`POST ${PUB}/mulai: token pengerjaan ${namaSiswa}`, async () => {
    const body = await harapSukses(
      await request.post(`${PUB}/mulai`, {
        data: {
          kode,
          siswa_id: siswaId,
          nama_responden: "Orang Tua E2E",
          hubungan_responden: "orang_tua",
          nomor_hp_responden: "081200000001",
          persetujuan: true
        }
      }),
      201
    );
    expect(body.data.nama_siswa).toBe(namaSiswa);
    expect(body.data.selesai).toBe(false);
    token = body.data.token;
  });

  await test.step(`GET ${PUB}/:token/pertanyaan: butir Level 1`, async () => {
    const body = await harapSukses(await request.get(`${PUB}/${token}/pertanyaan`));
    expect(body.data.total_soal).toBeGreaterThan(0);
    expect(body.data.pertanyaan).toHaveLength(body.data.total_soal);
    expect(body.data.total_dijawab).toBe(0);
    pertanyaan = body.data.pertanyaan;
  });

  await test.step(`PUT ${PUB}/:token/jawaban: jawab ${pertanyaan.length} butir`, async () => {
    let terakhir;
    for (const butir of pertanyaan) {
      const opsi = pilih(butir);
      const body = await harapSukses(
        await request.put(`${PUB}/${token}/jawaban`, {
          data: { pertanyaan_id: butir.id, opsi_jawaban_id: opsi.id }
        })
      );
      expect(body.data.opsi_jawaban_id).toBe(opsi.id);
      terakhir = body.data;
    }
    expect(terakhir.total_dijawab).toBe(pertanyaan.length);
  });

  let submit;
  await test.step(`POST ${PUB}/:token/submit-level-1: kirim Level 1 ${namaSiswa}`, async () => {
    submit = await harapSukses(await request.post(`${PUB}/${token}/submit-level-1`));
    expect(submit.data.token).toBe(token);
    expect(typeof submit.data.total_domain_terindikasi).toBe("number");
  });

  return { token, submit };
}

test.describe("04 Sesi dan Orang Tua", () => {
  let h;
  let kode;

  test.beforeAll(async ({ request }) => {
    h = auth(await login(request, AKUN.sekolah));
  });

  test("sekolah membuat sesi", async ({ request }) => {
    let tesId;
    let idSesi;

    await test.step("GET /api/sekolah/tes: pilih tes Level 1 pertama", async () => {
      const body = await harapSukses(await request.get("/api/sekolah/tes", h));
      expect(body.data.length).toBeGreaterThan(0);
      tesId = body.data[0].id;
    });

    await test.step("POST /api/sekolah/sesi: sesi baru berstatus aktif", async () => {
      const body = await harapSukses(
        await request.post("/api/sekolah/sesi", { ...h, data: { nama: `${SESI_E2E} draf`, tes_skrining_id: tesId } }),
        201
      );
      expect(body.data.kode).toMatch(/^[A-Z0-9]{6}$/);
      expect(body.data.status).toBe("aktif");
      expect(body.data.tes.id).toBe(tesId);
      idSesi = body.data.id;
      kode = body.data.kode;
    });

    await test.step("PATCH /api/sekolah/sesi/:id: ubah nama sesi", async () => {
      const body = await harapSukses(await request.patch(`/api/sekolah/sesi/${idSesi}`, { ...h, data: { nama: SESI_E2E } }));
      expect(body.data.nama).toBe(SESI_E2E);
      expect(body.data.kode).toBe(kode);
    });

    await test.step("PATCH /api/sekolah/sesi/:id: ubah status ditolak 400", async () => {
      const res = await request.patch(`/api/sekolah/sesi/${idSesi}`, { ...h, data: { status: "selesai" } });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toMatch(/Hanya nama sesi/);
    });
  });

  test("orang tua Raka: Level 1 terindikasi lalu Level 2", async ({ request }) => {
    // Butir 4 (Inatensi, ambang 1) dijawab "Ringan" (skor 2); butir lain skor 0.
    const pilih = (b) => (b.nomor_urut === 4 ? b.opsi_jawaban[2] : b.opsi_jawaban[0]);
    const { token, submit } = await isiLevel1(request, kode, RAKA, pilih);

    await test.step("Hasil submit Level 1 Raka: perlu tindak lanjut", async () => {
      expect(submit.data.jumlah_instrumen_lanjutan).toBeGreaterThanOrEqual(1);
      expect(submit.data.selesai).toBe(false);
      expect(submit.data.status).toBe("tindak_lanjut");
    });

    let sisa = submit.data.jumlah_instrumen_lanjutan;
    let terakhir;
    for (let putaran = 1; sisa > 0; putaran++) {
      let tesId;
      let pertanyaan;

      await test.step(`GET ${PUB}/:token/tindak-lanjut: ambil instrumen aktif ke-${putaran}`, async () => {
        const body = await harapSukses(await request.get(`${PUB}/${token}/tindak-lanjut`));
        expect(body.data.tindak_lanjut_tersedia).toBe(true);
        expect(body.data.instrumen_selesai).toBe(putaran - 1);
        const aktif = body.data.daftar_instrumen.find((i) => i.status === "aktif");
        expect(aktif, "tidak ada instrumen berstatus aktif").toBeTruthy();
        tesId = aktif.tes_skrining_id;
      });

      await test.step(`GET ${PUB}/:token/tindak-lanjut/:tes_skrining_id/pertanyaan: butir Level 2 ke-${putaran}`, async () => {
        const body = await harapSukses(await request.get(`${PUB}/${token}/tindak-lanjut/${tesId}/pertanyaan`));
        expect(body.data.tes_skrining_id).toBe(tesId);
        expect(body.data.total_soal).toBeGreaterThan(0);
        pertanyaan = body.data.pertanyaan;
      });

      await test.step(`PUT ${PUB}/:token/jawaban: jawab ${pertanyaan.length} butir Level 2 ke-${putaran}`, async () => {
        for (const butir of pertanyaan) {
          const body = await harapSukses(
            await request.put(`${PUB}/${token}/jawaban`, {
              data: { pertanyaan_id: butir.id, opsi_jawaban_id: butir.opsi_jawaban[0].id }
            })
          );
          expect(body.data.pertanyaan_id).toBe(butir.id);
        }
      });

      await test.step(`POST ${PUB}/:token/tindak-lanjut/:tes_skrining_id/submit: kirim Level 2 ke-${putaran}`, async () => {
        terakhir = await harapSukses(await request.post(`${PUB}/${token}/tindak-lanjut/${tesId}/submit`));
        expect(terakhir.data.tes_skrining_id).toBe(tesId);
        expect(terakhir.data.sisa_instrumen).toBe(sisa - 1);
        sisa = terakhir.data.sisa_instrumen;
      });
    }

    await test.step(`GET ${PUB}/:token/tindak-lanjut: seluruh instrumen selesai`, async () => {
      expect(terakhir.data.selesai).toBe(true);
      const body = await harapSukses(await request.get(`${PUB}/${token}/tindak-lanjut`));
      expect(body.data.seluruh_selesai).toBe(true);
      expect(body.data.status_skrining).toBe("selesai");
    });
  });

  test("orang tua Salsa: Level 1 tanpa domain terindikasi", async ({ request }) => {
    const { submit } = await isiLevel1(request, kode, SALSA, (b) => b.opsi_jawaban[0]);

    await test.step("Hasil submit Level 1 Salsa: selesai tanpa tindak lanjut", async () => {
      expect(submit.data.selesai).toBe(true);
      expect(submit.data.total_domain_terindikasi).toBe(0);
      expect(submit.data.jumlah_instrumen_lanjutan).toBe(0);
    });
  });
});

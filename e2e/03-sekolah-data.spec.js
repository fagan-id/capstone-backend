import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
import { AKUN, auth, harapSukses, login } from "./helpers.js";

test.describe.configure({ mode: "serial" });

const KELAS = "5E2E";
const SISWA = [
  { nisn: "9900000001", nama: "Raka E2E", jenis_kelamin: "L" },
  { nisn: "9900000002", nama: "Salsa E2E", jenis_kelamin: "P" }
];
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

test.describe("03 Data Sekolah", () => {
  let h;
  let idKelas;

  test.beforeAll(async ({ request }) => {
    h = auth(await login(request, AKUN.sekolah));
  });

  test("dashboard dan kelas", async ({ request }) => {
    await test.step("GET /api/sekolah/dashboard: angka dashboard sekolah", async () => {
      const body = await harapSukses(await request.get("/api/sekolah/dashboard", h));
      expect(typeof body.data.total_sesi).toBe("number");
      expect(Array.isArray(body.data.sesi_terbaru)).toBe(true);
    });

    await test.step(`POST /api/sekolah/kelas: tambah kelas ${KELAS}`, async () => {
      const body = await harapSukses(await request.post("/api/sekolah/kelas", { ...h, data: { nama: KELAS } }), 201);
      expect(body.data.nama).toBe(KELAS);
      expect(body.data.tingkat).toBe(5);
      idKelas = body.data.id;
    });

    await test.step(`GET /api/sekolah/kelas?search=${KELAS}: kelas ditemukan`, async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/kelas?search=${KELAS}`, h));
      expect(body.data.some((k) => k.id === idKelas)).toBe(true);
    });

    await test.step("GET /api/sekolah/kelas/ringkasan: total siswa dan kelas", async () => {
      const body = await harapSukses(await request.get("/api/sekolah/kelas/ringkasan", h));
      expect(typeof body.data.total_siswa).toBe("number");
      expect(typeof body.data.total_kelas).toBe("number");
    });

    await test.step("PATCH /api/sekolah/kelas/:id: ubah nama kelas", async () => {
      const body = await harapSukses(
        await request.patch(`/api/sekolah/kelas/${idKelas}`, { ...h, data: { nama: `${KELAS} Ubah` } })
      );
      expect(body.data.nama).toBe(`${KELAS} Ubah`);
    });

    await test.step(`PATCH /api/sekolah/kelas/:id: kembalikan nama ke ${KELAS}`, async () => {
      const body = await harapSukses(await request.patch(`/api/sekolah/kelas/${idKelas}`, { ...h, data: { nama: KELAS } }));
      expect(body.data.nama).toBe(KELAS);
    });
  });

  test("kelola siswa", async ({ request }) => {
    let idRaka;

    for (const siswa of SISWA) {
      await test.step(`POST /api/sekolah/siswa: tambah ${siswa.nama}`, async () => {
        const body = await harapSukses(
          await request.post("/api/sekolah/siswa", { ...h, data: { ...siswa, kelas_id: idKelas } }),
          201
        );
        expect(body.data.nisn).toBe(siswa.nisn);
        expect(body.data.kelas.id).toBe(idKelas);
      });
    }

    await test.step("POST /api/sekolah/siswa: NISN 3 digit ditolak 400", async () => {
      const res = await request.post("/api/sekolah/siswa", {
        ...h,
        data: { nisn: "123", nama: "Siswa Salah", jenis_kelamin: "L", kelas_id: idKelas }
      });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toMatch(/10 digit/);
    });

    // Cari lewat NISN: pencarian nama memakai contains, jadi bisa ikut mengenai nama siswa seed.
    await test.step(`GET /api/sekolah/siswa?search=${SISWA[0].nisn}: satu siswa`, async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/siswa?search=${SISWA[0].nisn}`, h));
      expect(body.pagination.total).toBe(1);
      expect(body.data[0].nama).toBe(SISWA[0].nama);
      idRaka = body.data[0].id;
    });

    await test.step("GET /api/sekolah/siswa/:id: detail siswa", async () => {
      const body = await harapSukses(await request.get(`/api/sekolah/siswa/${idRaka}`, h));
      expect(body.data.nama).toBe(SISWA[0].nama);
      expect(body.data.kelas.nama).toBe(KELAS);
    });

    await test.step("PATCH /api/sekolah/siswa/:id: isi tanggal lahir", async () => {
      const body = await harapSukses(
        await request.patch(`/api/sekolah/siswa/${idRaka}`, { ...h, data: { tanggal_lahir: "2015-05-20" } })
      );
      expect(body.data.tanggal_lahir).toBe("2015-05-20");
    });
  });

  test("impor siswa dari Excel", async ({ request }) => {
    let file;

    await test.step("GET /api/sekolah/siswa/impor/template: file xlsx", async () => {
      const res = await request.get("/api/sekolah/siswa/impor/template", h);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain(XLSX);

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await res.body());
      const ws = wb.worksheets[0];
      expect(ws.getRow(1).getCell(1).text).toBe("Nama Lengkap");
      // Impor hanya menerima "Laki-laki"/"Perempuan" (JENIS_KELAMIN di sekolahImporSiswa.js), bukan "P".
      ws.addRow(["Tari E2E", "9900000003", KELAS, "Perempuan"]);
      file = { name: "impor-e2e.xlsx", mimeType: XLSX, buffer: Buffer.from(await wb.xlsx.writeBuffer()) };
    });

    await test.step("POST /api/sekolah/siswa/impor/pratinjau: satu baris valid", async () => {
      const body = await harapSukses(
        await request.post("/api/sekolah/siswa/impor/pratinjau", { ...h, multipart: { file } })
      );
      expect(body.data.ringkasan).toEqual({ total: 1, valid: 1, bermasalah: 0 });
      expect(body.data.baris[0].kelas).toBe(KELAS);
    });

    await test.step("POST /api/sekolah/siswa/impor: satu siswa tersimpan", async () => {
      const body = await harapSukses(await request.post("/api/sekolah/siswa/impor", { ...h, multipart: { file } }), 201);
      expect(body.data.siswa_ditambahkan).toBe(1);
      expect(body.data.kelas_baru).toHaveLength(0);
    });

    await test.step("GET /api/sekolah/siswa?search=9900000003: siswa impor ditemukan", async () => {
      const body = await harapSukses(await request.get("/api/sekolah/siswa?search=9900000003", h));
      expect(body.pagination.total).toBe(1);
      expect(body.data[0].nama).toBe("Tari E2E");
      expect(body.data[0].kelas.nama).toBe(KELAS);
    });
  });
});

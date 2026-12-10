import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";
import * as monitoringService from "../src/services/superAdmin/superAdminMonitoringHasil.js";
import { validasiExportHasil } from "../src/validators/superAdmin/superAdminMonitoringHasil.js";

after(() => prisma.$disconnect());

const testConfig = {
  env: "test",
  isDevelopment: false,
  corsOrigin: ["http://localhost:3000"],
  jwt: config.jwt
};

function buatTestToken(role, id = 1, email = "admin@skriningabk.id") {
  return jwt.sign({ id, role, email }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn
  });
}

async function denganServer(fn) {
  const server = createApp({ config: testConfig, cekDatabase: async () => {} }).listen(0);
  await once(server, "listening");
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

test("getDaftarSesiSekolah mengembalikan sesi sekolah dengan jumlah peserta & selesai", async () => {
  const db = {
    sekolah: { findUnique: async () => ({ id: 1, nama: "SD Demo", npsn: "12345678", aktif: true }) },
    sesi_skrining: {
      count: async () => 1,
      findMany: async () => [
        {
          id: 5,
          kode: "ABC123",
          nama: "Sesi Awal",
          tanggal_pelaksanaan: new Date("2026-11-10T00:00:00Z"),
          status: "aktif",
          tes_skrining: { id: 1, nama: "Skrining Awal" },
          _count: { hasil_skrining: 10 },
          created_at: new Date("2026-11-10T00:00:00Z")
        }
      ]
    },
    hasil_skrining: {
      groupBy: async () => [{ sesi_skrining_id: 5, _count: { _all: 4 } }]
    }
  };

  const res = await monitoringService.getDaftarSesiSekolah(db, 1, { status: "aktif", sortBy: "tanggal" });
  assert.equal(res.sekolah.nama, "SD Demo");
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].jumlah_peserta, 10);
  assert.equal(res.items[0].jumlah_selesai, 4);
  assert.equal(res.items[0].tanggal_pelaksanaan, "2026-11-10");
});

test("getDetailSesiSekolah menyusun kartu Level 1 & Level 2 dan memfilter tahap serta kelas", async () => {
  const db = {
    sesi_skrining: {
      findFirst: async () => ({
        id: 5,
        kode: "ABC123",
        nama: "Sesi Awal",
        tanggal_pelaksanaan: new Date("2026-11-10T00:00:00Z"),
        status: "aktif",
        sekolah: { id: 1, nama: "SD Demo", npsn: "12345678" },
        tes_skrining: { id: 1, nama: "Skrining Awal" }
      })
    },
    hasil_skrining: {
      findMany: async () => [
        {
          id: 11,
          selesai: true,
          waktu_mulai: new Date(),
          waktu_selesai: new Date(),
          siswa: { id: 101, nisn: "0001", nama: "Budi", kelas_id: 2, kelas: { id: 2, nama: "4A" } },
          hasil_kategori: [{ terindikasi: true, kategori_asesmen: { id: 3, nama: "Depresi" } }],
          hasil_tes: [{ selesai: true, tes_skrining: { id: 20, nama: "Instrumen Lanjutan Depresi", level: 2 } }]
        },
        {
          id: 12,
          selesai: false,
          waktu_mulai: new Date(),
          waktu_selesai: null,
          siswa: { id: 102, nisn: "0002", nama: "Sari", kelas_id: 3, kelas: { id: 3, nama: "4B" } },
          hasil_kategori: [{ terindikasi: false, kategori_asesmen: { id: 3, nama: "Depresi" } }],
          hasil_tes: []
        }
      ]
    }
  };

  const detail = await monitoringService.getDetailSesiSekolah(db, 1, 5, {
    tahap: "perlu_tindak_lanjut",
    kelas_id: 2
  });

  assert.equal(detail.ringkasan.level_1.total_peserta, 2);
  assert.equal(detail.ringkasan.level_1.perlu_tindak_lanjut, 1);
  assert.equal(detail.ringkasan.level_2.instrumen.length, 1);
  assert.equal(detail.items.length, 1);
  assert.equal(detail.items[0].siswa.nama, "Budi");
});

test("getDetailSiswaSesi mengembalikan hasil read-only tanpa info orang tua maupun rekomendasi", async () => {
  const db = {
    hasil_skrining: {
      findFirst: async () => ({
        id: 11,
        selesai: true,
        nama_responden: "Ibu Rahasia",
        hubungan_responden: "Ibu",
        nomor_hp_responden: "081234567890",
        kesimpulan: "Kesimpulan untuk orang tua",
        waktu_mulai: new Date("2026-11-10T01:00:00Z"),
        waktu_selesai: new Date("2026-11-10T01:15:00Z"),
        siswa: { nama: "Budi", nisn: "0001", kelas: { nama: "4A" } },
        sesi_skrining: { id: 5, nama: "Sesi Awal", kode: "ABC123", tanggal_pelaksanaan: new Date("2026-11-10T00:00:00Z") },
        hasil_kategori: [
          {
            kategori_asesmen: { id: 4, nama: "Depresi", urutan: 4 },
            skor_tertinggi: 3,
            ambang_batas: 2,
            terindikasi: true,
            deskripsi: "Deskripsi domain",
            rekomendasi: "Rekomendasi rahasia"
          }
        ],
        hasil_tes: [
          {
            tes_skrining: { id: 20, nama: "Instrumen Lanjutan Depresi", level: 2 },
            selesai: true,
            metode_skoring: "t_score",
            total_skor: 30,
            skor_prorata: 30,
            rata_rata: null,
            t_score: 65.5,
            kategori_hasil: "Sedang",
            deskripsi_hasil: "Deskripsi L2",
            rekomendasi_hasil: "Rekomendasi L2 rahasia"
          }
        ],
        jawaban_siswa: []
      })
    }
  };

  const res = await monitoringService.getDetailSiswaSesi(db, 1, 5, 101);
  assert.equal(res.siswa.nama, "Budi");
  assert.equal(res.responden, undefined);
  assert.equal(res.kesimpulan, undefined);
  assert.equal(res.hasil_kategori[0].deskripsi, "Deskripsi domain");
  assert.equal(res.hasil_kategori[0].rekomendasi, undefined);
  assert.equal(res.hasil_tes[0].t_score, 65.5);
  assert.equal(res.hasil_tes[0].rekomendasi_hasil, undefined);
  assert.ok(res.teks_level_1.arti);
  assert.equal(res.teks_level_1.rekomendasi, undefined);
});

test("POST /api/super-admin/hasil/export menghasilkan CSV aman dengan BOM tanpa info responden/rekomendasi", async () => {
  const tokenAdmin = buatTestToken("SUPER_ADMIN", 1);

  const origSesiFindMany = prisma.sesi_skrining.findMany;
  const origHasilFindMany = prisma.hasil_skrining.findMany;

  prisma.sesi_skrining.findMany = async () => [{ id: 5 }];
  prisma.hasil_skrining.findMany = async () => [
    {
      id: 11,
      selesai: true,
      siswa: { id: 101, nisn: "0001", nama: "=CMD()", kelas: { nama: "4A" } },
      sesi_skrining: {
        id: 5,
        nama: "Sesi Awal",
        kode: "ABC123",
        tanggal_pelaksanaan: new Date("2026-11-10T00:00:00Z"),
        sekolah: { id: 1, nama: "SD Demo", npsn: "12345678" }
      },
      hasil_kategori: [{ terindikasi: true, kategori_asesmen: { nama: "Depresi" } }],
      hasil_tes: [{ selesai: true, kategori_hasil: "Sedang", total_skor: 30, tes_skrining: { nama: "Depresi L2", level: 2 } }]
    }
  ];

  try {
    await denganServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/super-admin/hasil/export`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenAdmin}`
        },
        body: JSON.stringify({ sessionIds: [5] })
      });

      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type"), /text\/csv/);
      const rawBuf = Buffer.from(await res.arrayBuffer());
      assert.deepEqual(rawBuf.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]));
      const csvText = rawBuf.toString("utf-8");
      assert.match(csvText, /Sekolah,NPSN,Sesi/);
      assert.match(csvText, /'=CMD\(\)/);
      assert.match(csvText, /Depresi L2: Sedang/);
    });
  } finally {
    prisma.sesi_skrining.findMany = origSesiFindMany;
    prisma.hasil_skrining.findMany = origHasilFindMany;
  }
});

const hasilEkspor = (over = {}) => ({
  id: 11,
  selesai: true,
  siswa: { id: 101, nisn: "0012345678", nama: "Budi, \"Si Kecil\"", kelas: null },
  sesi_skrining: {
    id: 5,
    nama: "Sesi Awal",
    kode: "ABC123",
    tanggal_pelaksanaan: new Date("2026-11-10T00:00:00Z"),
    sekolah: { id: 1, nama: "SD Demo", npsn: null }
  },
  hasil_kategori: [],
  hasil_tes: [],
  ...over
});

test("eksporHasilMassal menolak 404 bila ada sesi yang tidak ditemukan atau milik sekolah lain", async () => {
  const db = { sesi_skrining: { findMany: async () => [{ id: 5 }] } };
  await assert.rejects(
    () => monitoringService.eksporHasilMassal(db, { sessionIds: [5, 999], format: "csv" }),
    (err) => err.statusCode === 404 && /999/.test(err.message)
  );
});

test("eksporHasilMassal CSV: koma dan kutip di-escape, nilai kosong tetap kosong (bukan '-)", async () => {
  const db = {
    sesi_skrining: { findMany: async () => [{ id: 5 }] },
    hasil_skrining: { findMany: async () => [hasilEkspor()] }
  };
  const { csv } = await monitoringService.eksporHasilMassal(db, { sessionIds: [5], format: "csv" });
  const baris = csv.split("\r\n")[1];
  assert.match(baris, /"Budi, ""Si Kecil"""/);
  assert.doesNotMatch(baris, /'-/);
  assert.match(baris, /^SD Demo,,Sesi Awal,ABC123,2026-11-10,0012345678,/);
  assert.match(baris, /,Belum Dinilai,,$/);
});

test("eksporHasilMassal JSON mengembalikan item dengan array domain dan Level 2", async () => {
  const db = {
    sesi_skrining: { findMany: async () => [{ id: 5 }] },
    hasil_skrining: {
      findMany: async () => [
        hasilEkspor({
          hasil_kategori: [{ terindikasi: true, kategori_asesmen: { nama: "Depresi" } }],
          hasil_tes: [{ selesai: true, kategori_hasil: "Sedang", total_skor: 30, tes_skrining: { nama: "Depresi L2", level: 2 } }]
        })
      ]
    }
  };
  const hasil = await monitoringService.eksporHasilMassal(db, { sessionIds: [5], format: "json" });
  assert.equal(hasil.total_sesi, 1);
  assert.equal(hasil.total_baris, 1);
  assert.equal(hasil.items[0].perlu_tindak_lanjut, "Ya");
  assert.deepEqual(hasil.items[0].domain_terindikasi, ["Depresi"]);
  assert.deepEqual(hasil.items[0].hasil_level_2, ["Depresi L2: Sedang"]);
});

test("validasiExportHasil: wajib 1-100 sesi, ID unik, format csv/json, schoolId opsional", () => {
  assert.throws(() => validasiExportHasil({}), /minimal satu sesi/);
  assert.throws(() => validasiExportHasil({ sessionIds: Array.from({ length: 101 }, (_, i) => i + 1) }), /Maksimal 100/);
  assert.throws(() => validasiExportHasil({ sessionIds: [1], format: "xlsx" }), /'csv' atau 'json'/);
  assert.throws(() => validasiExportHasil({ sessionIds: [0] }), /bilangan bulat positif/);
  assert.deepEqual(validasiExportHasil({ sesi_ids: [3, 3, "4"], sekolah_id: "2", format: "JSON" }), {
    sessionIds: [3, 4],
    schoolId: 2,
    format: "json"
  });
});

test("POST /api/super-admin/hasil/export menolak token SEKOLAH (403)", async () => {
  await denganServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/super-admin/hasil/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${buatTestToken("SEKOLAH", 1)}` },
      body: JSON.stringify({ sessionIds: [5] })
    });
    assert.equal(res.status, 403);
  });
});

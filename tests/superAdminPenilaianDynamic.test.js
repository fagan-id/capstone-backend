import { test } from "node:test";
import assert from "node:assert/strict";
import * as penilaianService from "../src/services/superAdmin/superAdminPenilaianSkrining.js";
import { nilaiKategori } from "../src/services/public/penilaianSkrining.js";

test("updatePenilaianLevel1 menyimpan dan mengembalikan nilai_pemicu serta kondisi_pemicu dinamis", async () => {
  let savedData = null;
  const mockDb = {
    tes_skrining: { findUnique: async () => ({ id: 1, level: 1, nama: "Skrining Awal" }) },
    pertanyaan: {
      findFirst: async () => ({
        id: 20,
        kategori_asesmen_id: 11,
        tipe_jawaban: "ya_tidak",
        opsi_jawaban: [
          { label: "T", teks: "Tidak", skor: 0 },
          { label: "Y", teks: "Ya", skor: 2 },
          { label: "TT", teks: "Tidak tahu", skor: 2 }
        ]
      })
    },
    kategori_asesmen: {
      findUnique: async () => ({
        id: 11,
        nama: "Penggunaan Zat",
        urutan: 11,
        ambang_batas: 2,
        nilai_pemicu: null
      }),
      update: async ({ data }) => {
        savedData = data;
        return {
          id: 11,
          nama: "Penggunaan Zat",
          urutan: 11,
          ambang_batas: data.ambang_batas,
          nilai_pemicu: data.nilai_pemicu
        };
      }
    }
  };

  const res = await penilaianService.updatePenilaianLevel1(mockDb, 1, 11, {
    nilai_pemicu: ["ya"]
  });

  assert.equal(savedData.nilai_pemicu, JSON.stringify(["Ya"]));
  assert.deepEqual(res.nilai_pemicu, ["Ya"]);
  assert.equal(res.kondisi_pemicu, "Ya");
});

test("getPenilaian menandai opsi_tersedia.pemicu dan kondisi_pemicu mengikuti nilai_pemicu tersimpan", async () => {
  const mockDb = {
    tes_skrining: { findUnique: async () => ({ id: 1, level: 1, nama: "Skrining Awal" }) },
    pertanyaan: {
      findMany: async () => [
        {
          id: 20,
          kategori_asesmen_id: 11,
          tipe_jawaban: "ya_tidak",
          opsi_jawaban: [
            { label: "T", teks: "Tidak", skor: 0, urutan: 1 },
            { label: "Y", teks: "Ya", skor: 2, urutan: 2 },
            { label: "TT", teks: "Tidak tahu", skor: 2, urutan: 3 }
          ]
        }
      ]
    },
    kategori_asesmen: {
      findMany: async () => [
        {
          id: 11,
          nama: "Penggunaan Zat",
          urutan: 11,
          ambang_batas: 2,
          nilai_pemicu: JSON.stringify(["Ya"])
        }
      ]
    }
  };

  const res = await penilaianService.getPenilaian(mockDb, 1);
  assert.equal(res.aturan[0].kondisi_pemicu, "Ya");
  assert.deepEqual(res.aturan[0].nilai_pemicu, ["Ya"]);
  assert.equal(res.aturan[0].opsi_tersedia[1].pemicu, true);
  assert.equal(res.aturan[0].opsi_tersedia[2].pemicu, false);
});

test("nilaiKategori mengevaluasi checkbox nilai_pemicu dinamis pada ya_tidak", () => {
  const kategori = [{ id: 11, ambang_batas: 2, nilai_pemicu: JSON.stringify(["Ya"]) }];
  const pertanyaan = [{ id: 20, kategori_asesmen_id: 11 }];

  // Pilih "Tidak tahu" (skor 2), tetapi nilai_pemicu hanya ["Ya"] -> tidak terindikasi
  const res1 = nilaiKategori({
    kategori,
    pertanyaan,
    jawaban: [{ pertanyaan_id: 20, skor: 2, opsi_teks: "Tidak tahu" }]
  });
  assert.equal(res1[0].terindikasi, false);

  // Pilih "Ya" -> terindikasi
  const res2 = nilaiKategori({
    kategori,
    pertanyaan,
    jawaban: [{ pertanyaan_id: 20, skor: 2, opsi_teks: "Ya" }]
  });
  assert.equal(res2[0].terindikasi, true);
});

/**
 * Layanan Monitoring Sesi, Hasil Siswa (Read-Only), dan Ekspor Massal untuk Super Admin.
 * Berbagi helper pemformatan dengan services/sekolah/sekolahHasil.js,
 * namun tanpa info responden (orang tua) maupun rekomendasi.
 */

import AppError from "../../utils/appError.js";
import {
  INCLUDE_DETAIL_HASIL,
  formatDetailHasil,
  perluTindakLanjut
} from "../sekolah/sekolahHasil.js";

const tanggalIso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/**
 * Menetralkan sel CSV terhadap formula injection (Excel/Sheets) lalu membungkus tanda kutip bila perlu.
 * @param {*} val
 * @returns {string}
 */
function escapeCsvCell(val) {
  let str = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Memastikan sekolah ada.
 * @param {object} db
 * @param {number} sekolahId
 */
async function pastikanSekolahAda(db, sekolahId) {
  const sekolah = await db.sekolah.findUnique({
    where: { id: sekolahId },
    select: { id: true, nama: true, npsn: true, aktif: true }
  });
  if (!sekolah) {
    throw AppError.notFound("Data sekolah tidak ditemukan.");
  }
  return sekolah;
}

/**
 * Mengambil daftar sesi skrining milik satu sekolah untuk halaman Detail Sekolah (Super Admin).
 *
 * @param {object} db
 * @param {number} sekolahId
 * @param {{ page?: number, limit?: number, search?: string, status?: string, sortBy?: string, sortOrder?: "asc"|"desc" }} params
 */
export async function getDaftarSesiSekolah(db, sekolahId, {
  page = 1,
  limit = 10,
  search,
  status,
  sortBy = "tanggal_pelaksanaan",
  sortOrder = "desc"
} = {}) {
  const sekolah = await pastikanSekolahAda(db, sekolahId);

  const where = { sekolah_id: sekolahId };
  if (status) where.status = status;
  if (search) {
    where.OR = [
      { nama: { contains: search } },
      { kode: { contains: search } }
    ];
  }

  let orderBy;
  if (sortBy === "nama") {
    orderBy = [{ nama: sortOrder }, { id: "desc" }];
  } else if (sortBy === "created_at") {
    orderBy = [{ created_at: sortOrder }, { id: "desc" }];
  } else {
    orderBy = [{ tanggal_pelaksanaan: sortOrder }, { id: "desc" }];
  }

  const total = await db.sesi_skrining.count({ where });
  const items = await db.sesi_skrining.findMany({
    where,
    include: {
      tes_skrining: { select: { id: true, nama: true } },
      _count: { select: { hasil_skrining: true } }
    },
    orderBy,
    skip: (page - 1) * limit,
    take: limit
  });

  const selesai = items.length
    ? await db.hasil_skrining.groupBy({
        by: ["sesi_skrining_id"],
        where: { sesi_skrining_id: { in: items.map((s) => s.id) }, selesai: true },
        _count: { _all: true }
      })
    : [];
  const selesaiPerSesi = new Map(selesai.map((g) => [g.sesi_skrining_id, g._count._all]));

  return {
    sekolah,
    items: items.map((s) => ({
      id: s.id,
      kode: s.kode,
      nama: s.nama,
      tanggal_pelaksanaan: tanggalIso(s.tanggal_pelaksanaan),
      status: s.status,
      tes: s.tes_skrining,
      jumlah_peserta: s._count?.hasil_skrining ?? 0,
      jumlah_selesai: selesaiPerSesi.get(s.id) ?? 0,
      created_at: s.created_at
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

/**
 * Mengambil detail sesi dan daftar siswa peserta (read-only) untuk Super Admin,
 * lengkap dengan kartu ringkasan Level 1 & Level 2 serta filter tahap dan kelas.
 */
export async function getDetailSesiSekolah(db, sekolahId, sesiId, {
  page = 1,
  limit = 10,
  search,
  status,
  tahap,
  kelas_id,
  kelas
} = {}) {
  const sesi = await db.sesi_skrining.findFirst({
    where: { id: sesiId, sekolah_id: sekolahId },
    include: {
      sekolah: { select: { id: true, nama: true, npsn: true } },
      tes_skrining: { select: { id: true, nama: true } }
    }
  });

  if (!sesi) {
    throw AppError.notFound("Sesi skrining tidak ditemukan.");
  }

  const semuaHasil = await db.hasil_skrining.findMany({
    where: { sesi_skrining_id: sesiId },
    include: {
      siswa: {
        select: {
          id: true,
          nisn: true,
          nama: true,
          kelas_id: true,
          kelas: { select: { id: true, nama: true } }
        }
      },
      hasil_kategori: {
        select: {
          terindikasi: true,
          kategori_asesmen: { select: { id: true, nama: true } }
        }
      },
      hasil_tes: {
        include: {
          tes_skrining: { select: { id: true, nama: true, level: true } }
        }
      }
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }]
  });

  // Ringkasan Kartu Level 1 & Level 2
  let l1Selesai = 0;
  let l1BelumSelesai = 0;
  let perluTindak = 0;
  let tidakPerluTindak = 0;
  let l2Ditugaskan = 0;
  let l2Selesai = 0;
  const instrumenL2Map = new Map();
  const kelasMap = new Map();

  const terformat = semuaHasil.map((h) => {
    const tindak = perluTindakLanjut(h.hasil_kategori || []);
    const l2List = (h.hasil_tes || []).filter((t) => t.tes_skrining?.level === 2);
    const l2DoneCount = l2List.filter((t) => t.selesai).length;
    const domainTerindikasi = (h.hasil_kategori || [])
      .filter((k) => k.terindikasi)
      .map((k) => k.kategori_asesmen?.nama)
      .filter(Boolean);

    if (h.hasil_kategori && h.hasil_kategori.length > 0) {
      l1Selesai++;
      if (tindak) perluTindak++;
      else tidakPerluTindak++;
    } else {
      l1BelumSelesai++;
    }

    for (const t of l2List) {
      l2Ditugaskan++;
      if (t.selesai) l2Selesai++;
      const cur = instrumenL2Map.get(t.tes_skrining.id) || {
        id: t.tes_skrining.id,
        nama: t.tes_skrining.nama,
        jumlah_peserta: 0,
        jumlah_selesai: 0
      };
      cur.jumlah_peserta++;
      if (t.selesai) cur.jumlah_selesai++;
      instrumenL2Map.set(t.tes_skrining.id, cur);
    }

    if (h.siswa?.kelas) {
      kelasMap.set(h.siswa.kelas.id, h.siswa.kelas);
    }

    let tahapItem = "level_1";
    if (h.selesai) {
      tahapItem = "selesai";
    } else if (l2List.length > 0) {
      tahapItem = "level_2";
    }

    return {
      hasil_id: h.id,
      siswa: {
        id: h.siswa.id,
        nisn: h.siswa.nisn,
        nama: h.siswa.nama,
        kelas_id: h.siswa.kelas_id,
        kelas: h.siswa.kelas?.nama ?? null
      },
      status: h.selesai ? "selesai" : "belum_selesai",
      tahap: tahapItem,
      perlu_tindak_lanjut: tindak,
      domain_terindikasi: domainTerindikasi,
      jumlah_level_2_selesai: l2DoneCount,
      jumlah_level_2_total: l2List.length,
      waktu_mulai: h.waktu_mulai,
      waktu_selesai: h.waktu_selesai
    };
  });

  // Terapkan filter tabel siswa
  let filtered = terformat;
  if (status) {
    filtered = filtered.filter((item) => item.status === status);
  }
  if (tahap) {
    if (tahap === "perlu_tindak_lanjut") {
      filtered = filtered.filter((item) => item.perlu_tindak_lanjut === true);
    } else if (tahap === "tidak_perlu_tindak_lanjut") {
      filtered = filtered.filter((item) => item.perlu_tindak_lanjut === false);
    } else {
      filtered = filtered.filter((item) => item.tahap === tahap);
    }
  }
  if (kelas_id !== undefined) {
    filtered = filtered.filter((item) => item.siswa.kelas_id === kelas_id);
  }
  if (kelas) {
    const kLower = kelas.toLowerCase();
    filtered = filtered.filter((item) => (item.siswa.kelas || "").toLowerCase() === kLower);
  }
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (item) =>
        item.siswa.nama.toLowerCase().includes(q) ||
        (item.siswa.nisn || "").toLowerCase().includes(q)
    );
  }

  const total = filtered.length;
  const start = (page - 1) * limit;
  const pagedItems = filtered.slice(start, start + limit);

  return {
    sesi: {
      id: sesi.id,
      kode: sesi.kode,
      nama: sesi.nama,
      tanggal_pelaksanaan: tanggalIso(sesi.tanggal_pelaksanaan),
      status: sesi.status,
      tes: sesi.tes_skrining,
      sekolah: sesi.sekolah
    },
    ringkasan: {
      level_1: {
        total_peserta: semuaHasil.length,
        selesai: l1Selesai,
        belum_selesai: l1BelumSelesai,
        perlu_tindak_lanjut: perluTindak,
        tidak_perlu_tindak_lanjut: tidakPerluTindak
      },
      level_2: {
        total_ditugaskan: l2Ditugaskan,
        total_selesai: l2Selesai,
        instrumen: Array.from(instrumenL2Map.values())
      }
    },
    kelas_tersedia: Array.from(kelasMap.values()),
    items: pagedItems,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

/**
 * Mengambil detail hasil satu siswa dalam sesi (versi Super Admin: read-only,
 * tanpa info orang tua/responden dan tanpa rekomendasi).
 */
export async function getDetailSiswaSesi(db, sekolahId, sesiId, siswaId) {
  const h = await db.hasil_skrining.findFirst({
    where: {
      sesi_skrining_id: sesiId,
      siswa_id: siswaId,
      sesi_skrining: { sekolah_id: sekolahId }
    },
    include: INCLUDE_DETAIL_HASIL
  });

  if (!h) {
    throw AppError.notFound("Hasil skrining siswa pada sesi ini tidak ditemukan.");
  }

  return formatDetailHasil(h, {
    sertakanResponden: false,
    sertakanRekomendasi: false
  });
}

/**
 * Mengekspor hasil skrining secara massal dari daftar sesi yang dipilih (CSV atau JSON).
 * Tanpa info orang tua maupun rekomendasi sesuai kebijakan akses Super Admin.
 */
export async function eksporHasilMassal(db, { sessionIds, schoolId, format = "csv" }) {
  const whereSesi = { id: { in: sessionIds } };
  if (schoolId !== undefined) {
    whereSesi.sekolah_id = schoolId;
  }

  const sesiDitemukan = await db.sesi_skrining.findMany({
    where: whereSesi,
    select: { id: true }
  });

  // Sama seperti ekspor sekolah: satu ID yang salah menggagalkan ekspor, agar data tidak hilang diam-diam.
  if (sesiDitemukan.length !== sessionIds.length) {
    const ada = new Set(sesiDitemukan.map((s) => s.id));
    const hilang = sessionIds.filter((id) => !ada.has(id));
    throw AppError.notFound(`Sesi skrining tidak ditemukan: ${hilang.join(", ")}.`);
  }

  const validSesiIds = sesiDitemukan.map((s) => s.id);

  const hasilList = await db.hasil_skrining.findMany({
    where: { sesi_skrining_id: { in: validSesiIds } },
    include: {
      siswa: {
        select: {
          id: true,
          nisn: true,
          nama: true,
          kelas: { select: { nama: true } }
        }
      },
      sesi_skrining: {
        select: {
          id: true,
          nama: true,
          kode: true,
          tanggal_pelaksanaan: true,
          sekolah: { select: { id: true, nama: true, npsn: true } }
        }
      },
      hasil_kategori: {
        include: { kategori_asesmen: { select: { nama: true } } },
        orderBy: { kategori_asesmen: { urutan: "asc" } }
      },
      hasil_tes: {
        include: { tes_skrining: { select: { nama: true, level: true } } },
        orderBy: { id: "asc" }
      }
    },
    orderBy: [{ sesi_skrining_id: "asc" }, { id: "asc" }]
  });

  const rows = hasilList.map((h) => {
    const tindak = perluTindakLanjut(h.hasil_kategori || []);
    const domainTerindikasi = (h.hasil_kategori || [])
      .filter((k) => k.terindikasi)
      .map((k) => k.kategori_asesmen?.nama)
      .filter(Boolean);
    const hasilLevel2 = (h.hasil_tes || [])
      .filter((t) => t.tes_skrining?.level === 2)
      .map((t) => `${t.tes_skrining.nama}: ${t.kategori_hasil || (t.selesai ? `Skor ${t.total_skor}` : "Belum selesai")}`);

    return {
      // Kosong, bukan "-": pengaman formula CSV mengubah "-" menjadi "'-".
      sekolah: h.sesi_skrining.sekolah?.nama ?? "",
      npsn: h.sesi_skrining.sekolah?.npsn ?? "",
      sesi: h.sesi_skrining.nama,
      kode_sesi: h.sesi_skrining.kode,
      tanggal_pelaksanaan: tanggalIso(h.sesi_skrining.tanggal_pelaksanaan),
      nisn: h.siswa.nisn,
      nama_siswa: h.siswa.nama,
      kelas: h.siswa.kelas?.nama ?? "",
      status: h.selesai ? "Selesai" : "Belum Selesai",
      perlu_tindak_lanjut: tindak === null ? "Belum Dinilai" : tindak ? "Ya" : "Tidak",
      domain_terindikasi: domainTerindikasi,
      hasil_level_2: hasilLevel2
    };
  });

  if (format === "json") {
    return {
      format: "json",
      total_sesi: validSesiIds.length,
      total_baris: rows.length,
      items: rows
    };
  }

  const header = [
    "Sekolah",
    "NPSN",
    "Sesi",
    "Kode Sesi",
    "Tanggal Pelaksanaan",
    "NISN",
    "Nama Siswa",
    "Kelas",
    "Status",
    "Perlu Tindak Lanjut",
    "Domain Terindikasi",
    "Hasil Level 2"
  ];

  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.sekolah,
        r.npsn,
        r.sesi,
        r.kode_sesi,
        r.tanggal_pelaksanaan,
        r.nisn,
        r.nama_siswa,
        r.kelas,
        r.status,
        r.perlu_tindak_lanjut,
        r.domain_terindikasi.join("; "),
        r.hasil_level_2.join("; ")
      ]
        .map(escapeCsvCell)
        .join(",")
    )
  ];

  return {
    format: "csv",
    filename: `hasil-skrining-export-${new Date().toISOString().slice(0, 10)}.csv`,
    total_baris: rows.length,
    csv: `\uFEFF${lines.join("\r\n")}`
  };
}

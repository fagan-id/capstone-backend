/**
 * Validator Masukan Rute Super Admin - Monitoring Sesi, Detail Hasil, & Ekspor Massal.
 */

import AppError from "../../utils/appError.js";

/**
 * Validasi ID numerik positif.
 * @param {*} nilai
 * @param {string} pesan
 * @returns {number}
 */
export function validasiIdNumerik(nilai, pesan = "ID tidak valid.") {
  const angka = Number(nilai);
  if (!Number.isInteger(angka) || angka < 1) {
    throw AppError.badRequest(pesan);
  }
  return angka;
}

/**
 * Validasi query daftar sesi pada detail sekolah.
 */
export function validasiQuerySesiSekolah(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;

  let status = undefined;
  if (query.status !== undefined && String(query.status).trim() !== "") {
    const s = String(query.status).trim().toLowerCase();
    if (!["menunggu", "aktif", "selesai"].includes(s)) {
      throw AppError.badRequest("Status sesi harus menunggu, aktif, atau selesai.");
    }
    status = s;
  }

  let sortBy = "tanggal_pelaksanaan";
  if (typeof query.sortBy === "string" && query.sortBy.trim() !== "") {
    const sb = query.sortBy.trim();
    if (sb === "tanggal" || sb === "tanggal_pelaksanaan") sortBy = "tanggal_pelaksanaan";
    else if (sb === "created_at" || sb === "nama") sortBy = sb;
  }

  let sortOrder = "desc";
  if (typeof query.sortOrder === "string") {
    const so = query.sortOrder.trim().toLowerCase();
    if (so === "asc" || so === "desc") sortOrder = so;
  } else if (sortBy === "nama") {
    sortOrder = "asc";
  }

  return { page, limit, search, status, sortBy, sortOrder };
}

/**
 * Validasi query detail sesi (daftar siswa peserta dengan filter tahap & kelas).
 */
export function validasiQueryDetailSesiSekolah(query = {}) {
  let page = Number(query.page);
  if (!Number.isInteger(page) || page < 1) page = 1;

  let limit = Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1) limit = 10;
  if (limit > 100) limit = 100;

  const search = typeof query.search === "string" && query.search.trim() !== "" ? query.search.trim() : undefined;

  let status = undefined;
  if (query.status !== undefined && String(query.status).trim() !== "") {
    const s = String(query.status).trim().toLowerCase();
    if (s !== "selesai" && s !== "belum_selesai") {
      throw AppError.badRequest("Status hasil harus selesai atau belum_selesai.");
    }
    status = s;
  }

  let tahap = undefined;
  if (query.tahap !== undefined && String(query.tahap).trim() !== "") {
    const t = String(query.tahap).trim().toLowerCase();
    const validTahap = ["level_1", "level_2", "selesai", "perlu_tindak_lanjut", "tidak_perlu_tindak_lanjut"];
    if (!validTahap.includes(t)) {
      throw AppError.badRequest("Filter tahap tidak valid.");
    }
    tahap = t;
  }

  let kelas_id = undefined;
  const rawKelasId = query.kelas_id ?? query.kelasId;
  if (rawKelasId !== undefined && rawKelasId !== null && String(rawKelasId).trim() !== "") {
    kelas_id = validasiIdNumerik(rawKelasId, "ID kelas tidak valid.");
  }

  const kelas = typeof query.kelas === "string" && query.kelas.trim() !== "" ? query.kelas.trim() : undefined;

  return { page, limit, search, status, tahap, kelas_id, kelas };
}

/**
 * Validasi payload ekspor massal hasil skrining.
 */
export function validasiExportHasil(body = {}) {
  const data = body ?? {};
  const rawIds = data.sessionIds ?? data.sesi_ids;

  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw AppError.badRequest("Pilih minimal satu sesi skrining untuk diekspor.");
  }
  if (rawIds.length > 100) {
    throw AppError.badRequest("Maksimal 100 sesi dapat diekspor dalam satu permintaan.");
  }

  const sessionIds = [...new Set(rawIds.map((id) => validasiIdNumerik(id, "Setiap ID sesi harus berupa bilangan bulat positif.")))];

  let schoolId = undefined;
  const rawSchoolId = data.schoolId ?? data.sekolah_id;
  if (rawSchoolId !== undefined && rawSchoolId !== null && String(rawSchoolId).trim() !== "") {
    schoolId = validasiIdNumerik(rawSchoolId, "ID sekolah tidak valid.");
  }

  let format = "csv";
  if (data.format !== undefined && data.format !== null && String(data.format).trim() !== "") {
    const f = String(data.format).trim().toLowerCase();
    if (f !== "csv" && f !== "json") {
      throw AppError.badRequest("Format ekspor hanya mendukung 'csv' atau 'json'.");
    }
    format = f;
  }

  return { sessionIds, schoolId, format };
}

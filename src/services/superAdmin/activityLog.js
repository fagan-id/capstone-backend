/**
 * Helper pencatatan log aktivitas platform (activity_logs).
 * Aman dipanggil dengan mock Prisma pada unit test yang belum menyertakan model activity_logs.
 */

import logger from "../../utils/logger.js";

/**
 * Mencatat satu event aktivitas ke tabel activity_logs.
 * @param {object} db Prisma client / transaction
 * @param {{
 *   kategori: "sekolah" | "tes" | "sesi",
 *   aktivitas: string,
 *   detail: string,
 *   status: string,
 *   badge_color: "green" | "red" | "blue" | "orange",
 *   entitas_id?: number | null
 * }} entry
 */
export async function catatAktivitas(db, entry) {
  if (!db?.activity_logs || typeof db.activity_logs.create !== "function") {
    return null;
  }

  try {
    return await db.activity_logs.create({
      data: {
        kategori: String(entry.kategori).slice(0, 30),
        aktivitas: String(entry.aktivitas).slice(0, 150),
        detail: String(entry.detail).slice(0, 255),
        status: String(entry.status).slice(0, 50),
        badge_color: String(entry.badge_color).slice(0, 20),
        entitas_id: entry.entitas_id ?? null
      }
    });
  } catch (err) {
    // Log bersifat pelengkap: kegagalan tidak boleh menggagalkan aksi utama, tetapi harus terlihat.
    logger.warn(`Gagal mencatat aktivitas "${entry.aktivitas}": ${err.message}`);
    return null;
  }
}

/**
 * Mencatat aktivitas pembaruan tes skrining berdasarkan ID tes (mengambil nama bila belum tersedia).
 * @param {object} db
 * @param {number} tesId
 * @param {string} [namaTes]
 */
export async function catatAktivitasTesDiperbarui(db, tesId, namaTes) {
  let detail = namaTes;
  if (!detail && db?.tes_skrining && typeof db.tes_skrining.findUnique === "function") {
    try {
      const tes = await db.tes_skrining.findUnique({
        where: { id: tesId },
        select: { nama: true }
      });
      detail = tes?.nama;
    } catch {
      detail = undefined;
    }
  }

  return catatAktivitas(db, {
    kategori: "tes",
    aktivitas: "Tes Skrining diperbarui",
    detail: detail || `Tes #${tesId}`,
    status: "Diperbarui",
    badge_color: "blue",
    entitas_id: tesId
  });
}

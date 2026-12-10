/**
 * Rute API Kelola Sekolah & Monitoring Sesi/Hasil untuk Super Admin.
 * Endpoint CRUD Sekolah + daftar sesi, detail sesi, dan detail siswa (read-only),
 * dilindungi autentikasi Super Admin.
 */

import { Router } from "express";
import { verifyToken, authorizeRoles } from "../../middlewares/auth.middleware.js";
import {
  getDaftarSekolah,
  getDetailSekolah,
  tambahSekolah,
  updateSekolah,
  hapusSekolah
} from "../../controllers/superAdmin/superAdminKelolaSekolah.js";
import {
  getDaftarSesiSekolah,
  getDetailSesiSekolah,
  getDetailSiswaSesi
} from "../../controllers/superAdmin/superAdminMonitoringHasil.js";

const router = Router();

// Seluruh rute kelola sekolah wajib autentikasi JWT dan role SUPER_ADMIN
router.use(verifyToken, authorizeRoles("SUPER_ADMIN"));

// 1. Ambil daftar sekolah (dengan filter status, pencarian, sort, paginasi)
router.get("/", getDaftarSekolah);

// 2. Monitoring sesi & hasil siswa per sekolah (read-only)
router.get("/:id/sesi", getDaftarSesiSekolah);
router.get("/:id/sessions", getDaftarSesiSekolah);
router.get("/:id/sesi/:sessionId", getDetailSesiSekolah);
router.get("/:id/sessions/:sessionId", getDetailSesiSekolah);
router.get("/:id/sesi/:sessionId/siswa/:studentId", getDetailSiswaSesi);
router.get("/:id/sessions/:sessionId/students/:studentId", getDetailSiswaSesi);

// 3. Ambil detail satu sekolah
router.get("/:id", getDetailSekolah);

// 4. Tambah sekolah baru
router.post("/", tambahSekolah);

// 5. Perbarui data sekolah
router.put("/:id", updateSekolah);
router.patch("/:id", updateSekolah);

// 6. Hapus sekolah yang belum punya sesi (409 bila sudah ada)
router.delete("/:id", hapusSekolah);

export default router;

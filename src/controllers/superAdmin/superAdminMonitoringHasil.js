/**
 * Controller Rute Super Admin - Monitoring Sesi Sekolah, Hasil Siswa, dan Ekspor Massal.
 */

import ApiResponse from "../../utils/apiResponse.js";
import { prisma } from "../../lib/prisma.js";
import * as monitoringService from "../../services/superAdmin/superAdminMonitoringHasil.js";
import {
  validasiIdNumerik,
  validasiQuerySesiSekolah,
  validasiQueryDetailSesiSekolah,
  validasiExportHasil
} from "../../validators/superAdmin/superAdminMonitoringHasil.js";

/**
 * GET /api/super-admin/sekolah/:id/sesi
 */
export async function getDaftarSesiSekolah(req, res, next) {
  try {
    const sekolahId = validasiIdNumerik(req.params.id, "ID sekolah tidak valid.");
    const params = validasiQuerySesiSekolah(req.query);
    const hasil = await monitoringService.getDaftarSesiSekolah(prisma, sekolahId, params);

    return ApiResponse.success(res, {
      message: "Daftar sesi sekolah berhasil dimuat.",
      data: {
        sekolah: hasil.sekolah,
        items: hasil.items
      },
      meta: { pagination: hasil.pagination }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/super-admin/sekolah/:id/sesi/:sessionId
 */
export async function getDetailSesiSekolah(req, res, next) {
  try {
    const sekolahId = validasiIdNumerik(req.params.id, "ID sekolah tidak valid.");
    const sesiId = validasiIdNumerik(req.params.sessionId, "ID sesi skrining tidak valid.");
    const params = validasiQueryDetailSesiSekolah(req.query);
    const data = await monitoringService.getDetailSesiSekolah(prisma, sekolahId, sesiId, params);

    return ApiResponse.success(res, {
      message: "Detail sesi skrining berhasil dimuat.",
      data
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/super-admin/sekolah/:id/sesi/:sessionId/siswa/:studentId
 */
export async function getDetailSiswaSesi(req, res, next) {
  try {
    const sekolahId = validasiIdNumerik(req.params.id, "ID sekolah tidak valid.");
    const sesiId = validasiIdNumerik(req.params.sessionId, "ID sesi skrining tidak valid.");
    const siswaId = validasiIdNumerik(req.params.studentId, "ID siswa tidak valid.");
    const data = await monitoringService.getDetailSiswaSesi(prisma, sekolahId, sesiId, siswaId);

    return ApiResponse.success(res, {
      message: "Detail hasil skrining siswa berhasil dimuat.",
      data
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/super-admin/hasil/export
 */
export async function eksporHasilMassal(req, res, next) {
  try {
    const params = validasiExportHasil(req.body);
    const hasil = await monitoringService.eksporHasilMassal(prisma, params);

    if (hasil.format === "json") {
      return ApiResponse.success(res, {
        message: "Data ekspor hasil skrining berhasil dibuat.",
        data: hasil
      });
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${hasil.filename}"`);
    return res.status(200).send(hasil.csv);
  } catch (err) {
    return next(err);
  }
}

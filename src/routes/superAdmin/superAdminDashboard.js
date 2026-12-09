/**
 * Rute API Dashboard Super Admin.
 * Endpoint dilindungi autentikasi JWT dan otorisasi SUPER_ADMIN.
 */

import { Router } from "express";
import { verifyToken, authorizeRoles } from "../../middlewares/auth.middleware.js";
import {
  getDashboard,
  getDashboardStats,
  getDashboardActivities
} from "../../controllers/superAdmin/superAdminDashboard.js";

const router = Router();

// Seluruh rute dashboard wajib autentikasi JWT dan role SUPER_ADMIN
router.use(verifyToken, authorizeRoles("SUPER_ADMIN"));

// 1. Ambil ringkasan statistik KPI saja
router.get("/stats", getDashboardStats);

// 2. Ambil feed aktivitas terbaru terpisah (paginated)
router.get("/activities", getDashboardActivities);

// 3. Ambil ringkasan statistik KPI dan feed aktivitas terbaru sekaligus
router.get("/", getDashboard);

export default router;

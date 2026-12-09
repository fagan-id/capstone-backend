/**
 * Rute Super Admin - Ekspor Massal Hasil Skrining.
 */

import { Router } from "express";
import { verifyToken, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { eksporHasilMassal } from "../../controllers/superAdmin/superAdminMonitoringHasil.js";

const router = Router();

router.use(verifyToken, authorizeRoles("SUPER_ADMIN"));

router.post("/export", eksporHasilMassal);

export default router;

/**
 * Rute Referensi Wilayah Indonesia. Dipasang pada /api/regions.
 */

import { Router } from "express";
import { getProvinces, getRegencies, getDistricts } from "../controllers/regions.js";

const router = Router();

router.get("/provinces", getProvinces);
router.get("/regencies", getRegencies);
router.get("/districts", getDistricts);

export default router;

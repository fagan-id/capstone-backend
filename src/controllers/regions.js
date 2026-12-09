/**
 * Controller Referensi Wilayah Indonesia (Dropdown Bertingkat).
 */

import ApiResponse from "../utils/apiResponse.js";
import * as regionsService from "../services/regions.js";

/**
 * GET /api/regions/provinces
 */
export function getProvinces(req, res, next) {
  try {
    const data = regionsService.getProvinces({ search: req.query.search });
    return ApiResponse.success(res, {
      message: "Daftar provinsi berhasil dimuat.",
      data
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/regions/regencies?provinceId=...
 */
export function getRegencies(req, res, next) {
  try {
    const provinceId = req.query.provinceId ?? req.query.province_id;
    const data = regionsService.getRegencies(provinceId, { search: req.query.search });
    return ApiResponse.success(res, {
      message: "Daftar kabupaten/kota berhasil dimuat.",
      data
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/regions/districts?regencyId=...
 */
export function getDistricts(req, res, next) {
  try {
    const regencyId = req.query.regencyId ?? req.query.regency_id;
    const data = regionsService.getDistricts(regencyId, { search: req.query.search });
    return ApiResponse.success(res, {
      message: "Daftar kecamatan berhasil dimuat.",
      data
    });
  } catch (err) {
    return next(err);
  }
}

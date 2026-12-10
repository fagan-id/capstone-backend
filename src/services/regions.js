/**
 * Layanan Referensi Wilayah Administratif Indonesia (Provinsi, Kabupaten/Kota, Kecamatan).
 * Membaca dataset statis dari src/data/regions.json agar cepat dan tidak bergantung jaringan eksternal.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import AppError from "../utils/appError.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = join(__dirname, "..", "data", "regions.json");

let cache = null;

function muatDataWilayah() {
  if (!cache) {
    const raw = readFileSync(DATA_PATH, "utf-8");
    cache = JSON.parse(raw);
  }
  return cache;
}

function filterSearch(list, search) {
  if (!search || typeof search !== "string" || search.trim() === "") {
    return list;
  }
  const q = search.trim().toLowerCase();
  return list.filter((item) => item.name.toLowerCase().includes(q));
}

/**
 * Mengambil seluruh daftar provinsi di Indonesia.
 * @param {{ search?: string }} [query]
 */
export function getProvinces({ search } = {}) {
  const data = muatDataWilayah();
  return filterSearch(data.provinces || [], search);
}

/**
 * Mengambil daftar kabupaten/kota berdasarkan provinceId.
 * @param {string} provinceId
 * @param {{ search?: string }} [query]
 */
export function getRegencies(provinceId, { search } = {}) {
  if (!provinceId || String(provinceId).trim() === "") {
    throw AppError.badRequest("Parameter provinceId wajib diisi.");
  }
  const id = String(provinceId).trim();
  const data = muatDataWilayah();
  const list = data.regenciesByProvince?.[id];
  if (!list) {
    throw AppError.notFound("Provinsi tidak ditemukan.");
  }
  return filterSearch(list, search);
}

/**
 * Mengambil daftar kecamatan berdasarkan regencyId.
 * @param {string} regencyId
 * @param {{ search?: string }} [query]
 */
export function getDistricts(regencyId, { search } = {}) {
  if (!regencyId || String(regencyId).trim() === "") {
    throw AppError.badRequest("Parameter regencyId wajib diisi.");
  }
  const id = String(regencyId).trim();
  const data = muatDataWilayah();
  const list = data.districtsByRegency?.[id];
  if (!list) {
    throw AppError.notFound("Kabupaten/Kota tidak ditemukan.");
  }
  return filterSearch(list, search);
}

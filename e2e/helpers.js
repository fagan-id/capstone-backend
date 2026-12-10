import assert from "node:assert/strict";

export const AKUN = {
  superAdmin: "superadmin@demo.test",
  sekolah: "sekolah@demo.test",
  sekolahUsername: "sd_demo"
};
export const SESI_E2E = "Sesi E2E Playwright";
export const KODE_SEED = "ABC123";

export function passwordSeed() {
  const password = process.env.SEED_PASSWORD;
  if (!password) throw new Error("SEED_PASSWORD wajib diisi di .env untuk test e2e.");
  return password;
}

export async function harapSukses(res, status = 200) {
  const body = await res.json();
  assert.equal(res.status(), status, `Status ${res.status()} (harus ${status}): ${JSON.stringify(body)}`);
  assert.equal(body.success, true, `success bukan true: ${JSON.stringify(body)}`);
  return body;
}

export async function loginBody(request, identifier) {
  const res = await request.post("/api/auth/login", { data: { identifier, password: passwordSeed() } });
  if (res.status() === 401) {
    throw new Error(`Login ${identifier} ditolak (401). Pastikan SEED_PASSWORD di .env sama dengan yang dipakai saat seed.`);
  }
  return harapSukses(res);
}

export async function login(request, identifier) {
  const body = await loginBody(request, identifier);
  return body.data.token;
}

export function auth(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

import { test, expect } from "@playwright/test";
import { AKUN, auth, harapSukses, loginBody } from "./helpers.js";

test.describe.configure({ mode: "serial" });

test.describe("01 Sistem dan autentikasi", () => {
  test("health, login, otorisasi, dan logout", async ({ request }) => {
    let tokenSuperAdmin;
    let tokenSekolah;

    await test.step("GET /api/health: server dan database terhubung", async () => {
      const body = await harapSukses(await request.get("/api/health"));
      expect(body.data.status).toBe("OK");
      expect(body.data.database).toBe("terhubung");
    });

    await test.step("POST /api/auth/login: Super Admin dengan email", async () => {
      const body = await loginBody(request, AKUN.superAdmin);
      expect(body.data.role).toBe("SUPER_ADMIN");
      expect(body.data.token).toBeTruthy();
      tokenSuperAdmin = body.data.token;
    });

    await test.step("POST /api/auth/login: Sekolah dengan email", async () => {
      const body = await loginBody(request, AKUN.sekolah);
      expect(body.data.role).toBe("SEKOLAH");
    });

    await test.step("POST /api/auth/login: Sekolah dengan username", async () => {
      const body = await loginBody(request, AKUN.sekolahUsername);
      expect(body.data.role).toBe("SEKOLAH");
      expect(body.data.token).toBeTruthy();
      tokenSekolah = body.data.token;
    });

    await test.step("POST /api/auth/login: password salah ditolak 401", async () => {
      const res = await request.post("/api/auth/login", {
        data: { identifier: AKUN.superAdmin, password: "password-salah-e2e" }
      });
      expect(res.status()).toBe(401);
      expect((await res.json()).success).toBe(false);
    });

    await test.step("GET /api/auth/me: profil Super Admin", async () => {
      const body = await harapSukses(await request.get("/api/auth/me", auth(tokenSuperAdmin)));
      expect(body.data.user.email).toBe(AKUN.superAdmin);
    });

    await test.step("GET /api/super-admin/sekolah: tanpa token ditolak 401", async () => {
      // Cookie dari login sebelumnya akan ikut terkirim; kosongkan supaya benar-benar tanpa token.
      const res = await request.get("/api/super-admin/sekolah", { headers: { Cookie: "" } });
      expect(res.status()).toBe(401);
      expect((await res.json()).success).toBe(false);
    });

    await test.step("GET /api/super-admin/sekolah: token Sekolah ditolak 403", async () => {
      const res = await request.get("/api/super-admin/sekolah", auth(tokenSekolah));
      expect(res.status()).toBe(403);
      expect((await res.json()).success).toBe(false);
    });

    await test.step("GET /api/admin/dashboard: rute lama 404", async () => {
      const res = await request.get("/api/admin/dashboard", auth(tokenSuperAdmin));
      expect(res.status()).toBe(404);
      expect((await res.json()).success).toBe(false);
    });

    await test.step("POST /api/auth/logout: cookie token dihapus", async () => {
      const res = await request.post("/api/auth/logout", auth(tokenSuperAdmin));
      await harapSukses(res);
      expect(res.headers()["set-cookie"]).toContain("token=;");
    });
  });
});

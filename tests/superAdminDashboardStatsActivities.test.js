import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";
import * as dashboardService from "../src/services/superAdmin/superAdminDashboard.js";
import { catatAktivitas } from "../src/services/superAdmin/activityLog.js";

after(() => prisma.$disconnect());

const testConfig = {
  env: "test",
  isDevelopment: false,
  corsOrigin: ["http://localhost:3000"],
  jwt: config.jwt
};

function buatTestToken(role, id = 1, email = "admin@skriningabk.id") {
  return jwt.sign({ id, role, email }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn
  });
}

async function denganServer(fn) {
  const server = createApp({ config: testConfig, cekDatabase: async () => {} }).listen(0);
  await once(server, "listening");
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

test("catatAktivitas menyimpan entri ke activity_logs dan aman bila model tidak ada", async () => {
  assert.equal(await catatAktivitas({}, { kategori: "sekolah" }), null);

  let saved = null;
  const mockDb = {
    activity_logs: {
      create: async ({ data }) => {
        saved = data;
        return { id: 1, ...data };
      }
    }
  };

  const res = await catatAktivitas(mockDb, {
    kategori: "sekolah",
    aktivitas: "Sekolah baru ditambahkan",
    detail: "SD Harapan",
    status: "Baru",
    badge_color: "green",
    entitas_id: 10
  });

  assert.equal(res.id, 1);
  assert.equal(saved.status, "Baru");
  assert.equal(saved.entitas_id, 10);
});

test("getDashboardActivities membaca dari activity_logs bila terisi dan mendukung filter & pagination", async () => {
  const logs = [
    {
      id: 2,
      kategori: "sesi",
      aktivitas: "Sesi baru dibuat",
      detail: "SD Harapan — Sesi 1",
      status: "Sesi Baru",
      badge_color: "orange",
      created_at: new Date("2026-10-02T10:00:00Z")
    },
    {
      id: 1,
      kategori: "sekolah",
      aktivitas: "Sekolah baru ditambahkan",
      detail: "SD Harapan",
      status: "Baru",
      badge_color: "green",
      created_at: new Date("2026-10-01T10:00:00Z")
    }
  ];

  const db = {
    activity_logs: {
      count: async ({ where } = {}) => {
        if (!where || !where.kategori) return logs.length;
        return logs.filter((l) => l.kategori === where.kategori).length;
      },
      findMany: async ({ where, skip = 0, take = 5 } = {}) => {
        const filtered = where?.kategori ? logs.filter((l) => l.kategori === where.kategori) : logs;
        return filtered.slice(skip, skip + take);
      }
    }
  };

  const page1 = await dashboardService.getDashboardActivities(db, { page: 1, limit: 1 });
  assert.equal(page1.aktivitas_terbaru.length, 1);
  assert.equal(page1.aktivitas_terbaru[0].status, "Sesi Baru");
  assert.equal(page1.pagination.total_items, 2);
  assert.equal(page1.pagination.total_pages, 2);

  const onlySekolah = await dashboardService.getDashboardActivities(db, {
    page: 1,
    limit: 5,
    kategori: "sekolah"
  });
  assert.equal(onlySekolah.aktivitas_terbaru.length, 1);
  assert.equal(onlySekolah.aktivitas_terbaru[0].status, "Baru");
});

test("GET /api/super-admin/dashboard/stats dan /activities berjalan terpisah untuk SUPER_ADMIN", async () => {
  const tokenAdmin = buatTestToken("SUPER_ADMIN", 1);

  const orig = {
    sekolahCount: prisma.sekolah.count,
    sesiCount: prisma.sesi_skrining.count,
    siswaCount: prisma.siswa.count,
    hasilFindMany: prisma.hasil_skrining.findMany,
    logCount: prisma.activity_logs?.count,
    logFindMany: prisma.activity_logs?.findMany
  };

  prisma.sekolah.count = async ({ where } = {}) => (where?.aktif ? 21 : 24);
  prisma.sesi_skrining.count = async () => 8;
  prisma.siswa.count = async () => 1247;
  prisma.hasil_skrining.findMany = async () => [{ siswa_id: 1 }, { siswa_id: 2 }];
  if (prisma.activity_logs) {
    prisma.activity_logs.count = async () => 1;
    prisma.activity_logs.findMany = async () => [
      {
        id: 10,
        kategori: "tes",
        aktivitas: "Tes Skrining diperbarui",
        detail: "Skrining Awal",
        status: "Diperbarui",
        badge_color: "blue",
        created_at: new Date("2026-10-05T08:00:00Z")
      }
    ];
  }

  try {
    await denganServer(async (baseUrl) => {
      const resStats = await fetch(`${baseUrl}/api/super-admin/dashboard/stats`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` }
      });
      assert.equal(resStats.status, 200);
      const bodyStats = await resStats.json();
      assert.equal(bodyStats.success, true);
      assert.equal(bodyStats.data.statistik.sekolah_aktif, 21);
      assert.equal(bodyStats.data.statistik.sesi_aktif, 8);
      assert.equal(bodyStats.data.statistik.total_siswa_diskrining, 2);

      const resAct = await fetch(`${baseUrl}/api/super-admin/dashboard/activities?page=1&limit=10`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` }
      });
      assert.equal(resAct.status, 200);
      const bodyAct = await resAct.json();
      assert.equal(bodyAct.success, true);
      assert.equal(bodyAct.data.length, 1);
      assert.equal(bodyAct.data[0].status, "Diperbarui");
      assert.equal(bodyAct.pagination.page, 1);
    });
  } finally {
    prisma.sekolah.count = orig.sekolahCount;
    prisma.sesi_skrining.count = orig.sesiCount;
    prisma.siswa.count = orig.siswaCount;
    prisma.hasil_skrining.findMany = orig.hasilFindMany;
    if (prisma.activity_logs) {
      prisma.activity_logs.count = orig.logCount;
      prisma.activity_logs.findMany = orig.logFindMany;
    }
  }
});

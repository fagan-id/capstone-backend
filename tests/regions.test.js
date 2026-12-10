import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { config } from "../src/config/index.js";

after(() => prisma.$disconnect());

const testConfig = {
  env: "test",
  isDevelopment: false,
  corsOrigin: ["http://localhost:3000"],
  jwt: config.jwt
};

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

test("GET /api/regions/provinces mengembalikan seluruh provinsi dan mendukung search", async () => {
  await denganServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/regions/provinces`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data));
    assert.equal(body.data.length, 34);

    const resCari = await fetch(`${baseUrl}/api/regions/provinces?search=Yogyakarta`);
    assert.equal(resCari.status, 200);
    const bodyCari = await resCari.json();
    assert.equal(bodyCari.data.length, 1);
    assert.equal(bodyCari.data[0].id, "34");
  });
});

test("GET /api/regions/regencies mengembalikan kabupaten/kota sesuai provinceId dan menangani error", async () => {
  await denganServer(async (baseUrl) => {
    const resMissing = await fetch(`${baseUrl}/api/regions/regencies`);
    assert.equal(resMissing.status, 400);

    const res404 = await fetch(`${baseUrl}/api/regions/regencies?provinceId=9999`);
    assert.equal(res404.status, 404);

    const resOk = await fetch(`${baseUrl}/api/regions/regencies?provinceId=34`);
    assert.equal(resOk.status, 200);
    const body = await resOk.json();
    assert.equal(body.success, true);
    assert.equal(body.data.length, 5);
    assert.ok(body.data.some((r) => r.id === "3404"));
  });
});

test("GET /api/regions/districts mengembalikan kecamatan sesuai regencyId dan menangani error", async () => {
  await denganServer(async (baseUrl) => {
    const resMissing = await fetch(`${baseUrl}/api/regions/districts`);
    assert.equal(resMissing.status, 400);

    const res404 = await fetch(`${baseUrl}/api/regions/districts?regencyId=999999`);
    assert.equal(res404.status, 404);

    const resOk = await fetch(`${baseUrl}/api/regions/districts?regencyId=3404`);
    assert.equal(resOk.status, 200);
    const body = await resOk.json();
    assert.equal(body.success, true);
    assert.ok(body.data.length >= 10);
  });
});

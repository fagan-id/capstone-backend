import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import * as sekolahService from "../src/services/superAdmin/superAdminKelolaSekolah.js";

test("sekolahService.getDaftarSekolah mengambil daftar dan memformat total sesi", async () => {
  const dummySekolah = [
    {
      id: 1,
      npsn: "12345678",
      nama: "SDN Sukamaju 01",
      email: "admin@sukamaju.sch.id",
      username: "sdnsukamaju01",
      alamat: "Jl. Pendidikan No. 1",
      kontak_telepon: "08123456789",
      password_hash: "secret_hash",
      aktif: true,
      created_at: new Date("2026-01-15T10:00:00Z"),
      updated_at: new Date("2026-01-15T10:00:00Z"),
      _count: { sesi_skrining: 12 }
    },
    {
      id: 2,
      npsn: "87654321",
      nama: "SD Al-Hikmah",
      email: "admin@alhikmah.sch.id",
      username: "alhikmah",
      alamat: null,
      kontak_telepon: null,
      password_hash: "secret_hash_2",
      aktif: false,
      created_at: new Date("2026-01-10T10:00:00Z"),
      updated_at: new Date("2026-01-10T10:00:00Z"),
      _count: { sesi_skrining: 5 }
    }
  ];

  let queryCaptured = null;
  const mockDb = {
    sekolah: {
      count: async ({ where }) => {
        queryCaptured = { where };
        return 2;
      },
      findMany: async (args) => {
        queryCaptured = { ...queryCaptured, ...args };
        return dummySekolah;
      }
    }
  };

  const hasil = await sekolahService.getDaftarSekolah(mockDb, {
    page: 1,
    limit: 10,
    search: "Sukamaju",
    status: true,
    sortBy: "nama",
    sortOrder: "asc"
  });

  assert.equal(hasil.pagination.page, 1);
  assert.equal(hasil.pagination.limit, 10);
  assert.equal(hasil.pagination.total, 2);
  assert.equal(hasil.pagination.totalPages, 1);
  assert.equal(hasil.items.length, 2);

  // Verifikasi total_sesi dipetakan dari _count
  assert.equal(hasil.items[0].total_sesi, 12);
  assert.equal(hasil.items[1].total_sesi, 5);

  // Verifikasi password_hash TIDAK bocor ke respon
  assert.equal(hasil.items[0].password_hash, undefined);
  assert.equal(hasil.items[1].password_hash, undefined);

  // Verifikasi query Prisma
  assert.equal(queryCaptured.where.aktif, true);
  assert.ok(queryCaptured.where.OR.length > 0);
  assert.deepEqual(queryCaptured.orderBy, { nama: "asc" });
});

test("sekolahService.getDetailSekolah mengembalikan detail sekolah atau 404", async () => {
  const dummy = {
    id: 1,
    npsn: "12345678",
    nama: "SDN Sukamaju 01",
    email: "admin@sukamaju.sch.id",
    username: "sdnsukamaju01",
    alamat: null,
    kontak_telepon: null,
    password_hash: "secret_hash",
    aktif: true,
    created_at: new Date(),
    updated_at: new Date(),
    _count: { sesi_skrining: 12 }
  };

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        if (where.id === 1) return dummy;
        return null;
      }
    }
  };

  const sukses = await sekolahService.getDetailSekolah(mockDb, 1);
  assert.equal(sukses.id, 1);
  assert.equal(sukses.nama, "SDN Sukamaju 01");
  assert.equal(sukses.total_sesi, 12);
  assert.equal(sukses.password_hash, undefined);

  await assert.rejects(
    async () => sekolahService.getDetailSekolah(mockDb, 999),
    (err) => err.statusCode === 404 && /tidak ditemukan/.test(err.message)
  );
});

test("sekolahService.tambahSekolah menolak email duplikat di sekolah atau super_admin", async () => {
  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        if (where.email === "duplikat@sekolah.sch.id") return { id: 10 };
        if (where.npsn === "99999999") return { id: 20 };
        return null;
      }
    },
    super_admin: {
      findUnique: async ({ where }) => {
        if (where.email === "admin@superadmin.id") return { id: 1 };
        return null;
      }
    }
  };

  const dataDasar = {
    nama: "SD Baru",
    npsn: "20104567",
    alamat: "Jl. Uji No. 1",
    provinsi: "Jawa Barat",
    kabupaten_kota: "Kota Bandung",
    kecamatan: "Coblong",
    password: "Password123!"
  };

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        ...dataDasar,
        email: "duplikat@sekolah.sch.id"
      }),
    (err) => err.statusCode === 409 && /Email admin sekolah sudah terdaftar/.test(err.message)
  );

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        ...dataDasar,
        email: "admin@superadmin.id"
      }),
    (err) => err.statusCode === 409 && /Email sudah digunakan oleh akun Super Admin/.test(err.message)
  );

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        ...dataDasar,
        email: "baru@sekolah.sch.id",
        npsn: "99999999"
      }),
    (err) => err.statusCode === 409 && /NPSN sudah terdaftar pada sekolah lain/.test(err.message)
  );
});

test("sekolahService.tambahSekolah membuat sekolah baru dengan password ter-hash dan auto-generate username", async () => {
  let createdData = null;

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        // Anggap belum ada npsn atau username yang bentrok
        return null;
      },
      create: async ({ data }) => {
        createdData = data;
        return {
          id: 5,
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
          _count: { sesi_skrining: 0 }
        };
      }
    },
    super_admin: {
      findUnique: async () => null
    }
  };

  const hasil = await sekolahService.tambahSekolah(mockDb, {
    nama: "SD Cempaka 03",
    npsn: "20104567",
    alamat: "Jl. Cempaka No. 3",
    provinsi: "Jawa Barat",
    kabupaten_kota: "Kota Bandung",
    kecamatan: "Coblong",
    email: "admin@cempaka03.sch.id",
    password: "PasswordRahasia123!",
    aktif: true
  });

  assert.equal(hasil.id, 5);
  assert.equal(hasil.nama, "SD Cempaka 03");
  assert.equal(hasil.email, "admin@cempaka03.sch.id");
  assert.equal(hasil.npsn, "20104567");
  assert.equal(hasil.alamat, "Jl. Cempaka No. 3");
  assert.equal(hasil.provinsi, "Jawa Barat");
  assert.equal(hasil.kabupaten_kota, "Kota Bandung");
  assert.equal(hasil.kecamatan, "Coblong");
  assert.equal(hasil.total_sesi, 0);
  assert.equal(hasil.password_hash, undefined);

  // NPSN disimpan apa adanya dari klien (bukan angka acak)
  assert.equal(createdData.npsn, "20104567");

  // Verifikasi username terbuat otomatis dari email
  assert.equal(createdData.username, "admin");

  // Verifikasi password_hash di-hash menggunakan bcrypt
  const valid = await bcrypt.compare("PasswordRahasia123!", createdData.password_hash);
  assert.equal(valid, true);
});

test("sekolahService.updateSekolah memperbarui field tanpa mengubah password bila password tidak diisi", async () => {
  const existingSekolah = {
    id: 1,
    npsn: "12345678",
    nama: "SD Lama",
    email: "lama@sekolah.sch.id",
    username: "sd_lama",
    alamat: null,
    kontak_telepon: null,
    password_hash: "hash_lama",
    aktif: true
  };

  let updatedPayload = null;

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => {
        if (where.id === 1) return existingSekolah;
        return null;
      },
      findFirst: async () => null,
      update: async ({ where, data }) => {
        updatedPayload = data;
        return {
          ...existingSekolah,
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
          _count: { sesi_skrining: 8 }
        };
      }
    },
    super_admin: {
      findUnique: async () => null
    }
  };

  const hasil = await sekolahService.updateSekolah(mockDb, 1, {
    nama: "SD Baru Diperbarui",
    provinsi: "Jawa Barat",
    kabupaten_kota: "Kota Bandung",
    kecamatan: "Sukasari",
    aktif: false
  });

  assert.equal(hasil.nama, "SD Baru Diperbarui");
  assert.equal(hasil.aktif, false);
  assert.equal(hasil.total_sesi, 8);
  assert.equal(hasil.provinsi, "Jawa Barat");
  assert.equal(hasil.kabupaten_kota, "Kota Bandung");
  assert.equal(hasil.kecamatan, "Sukasari");

  // Password tidak ada dalam payload update
  assert.equal(updatedPayload.password_hash, undefined);
  assert.equal(updatedPayload.nama, "SD Baru Diperbarui");
  assert.equal(updatedPayload.aktif, false);
  assert.equal(updatedPayload.provinsi, "Jawa Barat");
  assert.equal(updatedPayload.kabupaten_kota, "Kota Bandung");
  assert.equal(updatedPayload.kecamatan, "Sukasari");
});

test("sekolahService.updateSekolah meng-hash password baru bila disediakan", async () => {
  const existingSekolah = {
    id: 1,
    npsn: "12345678",
    nama: "SD Lama",
    email: "lama@sekolah.sch.id",
    username: "sd_lama",
    password_hash: "hash_lama",
    aktif: true
  };

  let updatedPayload = null;

  const mockDb = {
    sekolah: {
      findUnique: async ({ where }) => (where.id === 1 ? existingSekolah : null),
      findFirst: async () => null,
      update: async ({ data }) => {
        updatedPayload = data;
        return {
          ...existingSekolah,
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
          _count: { sesi_skrining: 0 }
        };
      }
    },
    super_admin: { findUnique: async () => null }
  };

  await sekolahService.updateSekolah(mockDb, 1, {
    password: "PasswordBaruGanti456!"
  });

  assert.ok(updatedPayload.password_hash);
  assert.notEqual(updatedPayload.password_hash, "hash_lama");
  const isValid = await bcrypt.compare("PasswordBaruGanti456!", updatedPayload.password_hash);
  assert.equal(isValid, true);
});

test("sekolahService.tambahSekolah menangani error Prisma P2002 (unique constraint failed saat create)", async () => {
  const prismaError = new Error("Unique constraint failed");
  prismaError.code = "P2002";
  prismaError.meta = { target: ["email"] };

  const mockDb = {
    sekolah: {
      findUnique: async () => null,
      create: async () => {
        throw prismaError;
      }
    },
    super_admin: { findUnique: async () => null }
  };

  await assert.rejects(
    async () =>
      sekolahService.tambahSekolah(mockDb, {
        nama: "SD Cempaka",
        npsn: "20104567",
        alamat: "Jl. Cempaka No. 1",
        provinsi: "Jawa Barat",
        kabupaten_kota: "Kota Bandung",
        kecamatan: "Coblong",
        email: "cempaka@test.sch.id",
        password: "Password123!"
      }),
    (err) => err.statusCode === 409 && /Email admin sekolah sudah terdaftar/.test(err.message)
  );
});

test("sekolahService.updateSekolah menangani error Prisma P2002 (unique constraint failed saat update)", async () => {
  const existingSekolah = {
    id: 1,
    nama: "SD Lama",
    email: "lama@sekolah.sch.id",
    username: "sd_lama",
    password_hash: "hash_lama",
    aktif: true
  };

  const prismaError = new Error("Unique constraint failed");
  prismaError.code = "P2002";
  prismaError.meta = { target: ["username"] };

  const mockDb = {
    sekolah: {
      findUnique: async () => existingSekolah,
      findFirst: async () => null,
      update: async () => {
        throw prismaError;
      }
    },
    super_admin: { findUnique: async () => null }
  };

  await assert.rejects(
    async () =>
      sekolahService.updateSekolah(mockDb, 1, {
        username: "sd_bentrok"
      }),
    (err) => err.statusCode === 409 && /Username sudah digunakan oleh akun lain/.test(err.message)
  );
});

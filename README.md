# capstone-backend

Backend untuk sistem skrining (Super Admin, Sekolah, Orang Tua/Wali): Express 5, MySQL 8.0, dan Prisma 7. Daftar endpoint ada di bagian [Endpoint](#endpoint).

## Prasyarat

- Node.js 22.12 atau lebih baru
- MySQL 8.0, salah satu dari:
  - **Laragon** (bawaan, port `3306`)
  - **Docker Desktop** dengan Docker Compose (opsional, port `3307`, sudah termasuk phpMyAdmin)

## Cara menjalankan

```powershell
Copy-Item .env.example .env   # lalu isi password dan JWT_SECRET di .env
npm install
npm run db:migrate             # membuat tabel
npm run db:generate            # membuat Prisma Client di generated/
npm run db:seed                # akun demo (butuh SEED_PASSWORD di .env)
npm run dev
```

Setelah `git pull`, jalankan `npm run db:migrate` dan `npm run db:generate` lagi bila ada folder baru di `prisma/migrations`. Tanpa itu, test dan server gagal karena kolom atau tabel baru belum ada (misalnya `activity_logs`, `sekolah.provinsi`). Backup database dulu sebelum migrasi:

```powershell
$env:MYSQL_PWD = "<DB_PASSWORD>"
mysqldump --no-tablespaces -h 127.0.0.1 -u <DB_USER> capstone_skrining --result-file=backups\backup.sql
```

Folder `backups/` sudah di-gitignore.

| Variabel `.env` | Fungsi |
|-----------------|--------|
| `NODE_ENV`, `PORT` | Mode dan port server (bawaan `5000`) |
| `CORS_ORIGIN` | Alamat frontend yang boleh memanggil API (cookie ikut dikirim) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Kunci dan masa berlaku token (bawaan `1d`) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Koneksi MySQL |
| `DB_ROOT_PASSWORD`, `PMA_PORT` | Hanya untuk Docker |
| `SEED_PASSWORD` | Password akun demo, minimal 8 karakter |

Server menolak menyala bila `DB_USER`, `DB_PASSWORD`, `DB_NAME`, atau `JWT_SECRET` kosong. Isi `JWT_SECRET` dengan string acak yang panjang, misalnya hasil `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Jangan pernah meng-commit nilainya.

### Memakai Docker (opsional)

Set `DB_PORT=3307` di `.env`, lalu jalankan `npm run docker:up` sebelum `npm run db:migrate`.

- Volume MySQL yang dibuat sebelum ada folder `docker/mysql/init` belum punya hak shadow database untuk `db:migrate`. Jalankan sekali: `docker compose exec mysql sh /docker-entrypoint-initdb.d/01-shadow-grant.sh`.
- `DB_USER` tidak boleh `root`; image MySQL menolaknya dan container akan berhenti. Lihat penyebabnya dengan `docker compose logs mysql`.
- Password di `.env` dipakai saat volume MySQL pertama kali dibuat. Jika password diganti setelah itu, jalankan `docker compose down -v` (**menghapus data database**) lalu `npm run docker:up` lagi.

## Akun demo

Semua akun seed memakai password `SEED_PASSWORD`:

| Peran | Login |
|-------|-------|
| Super Admin | `superadmin@demo.test` |
| Sekolah | `sekolah@demo.test` atau username `sd_demo` |

Seed juga membuat sesi skrining dengan kode `ABC123` dan sesi contoh `HSLDMO` yang sudah berisi hasil.

Seed tidak pernah mengubah akun yang sudah ada. Jika `SEED_PASSWORD` diganti setelah seed pertama, password lama tetap berlaku; hapus baris akun demo lalu jalankan `npm run db:seed` lagi.

## Alamat

| Layanan | URL |
|---------|-----|
| API | http://localhost:5000/api |
| API health | http://localhost:5000/api/health |
| phpMyAdmin (hanya Docker) | http://localhost:8081 |

## Endpoint

Semua endpoint berada di bawah prefix `/api`. Rincian tiap endpoint (field, aturan validasi, format respons, kode error) ada di **[docs/api.md](docs/api.md)**.

| Grup | Prefix | Akses |
|------|--------|-------|
| Health | `GET /health` | publik |
| Autentikasi | `/auth` (`login`, `logout`, `me`) | publik; `me` butuh token |
| Wilayah Indonesia | `/regions` (`provinces`, `regencies`, `districts`) | publik |
| Skrining orang tua/wali | `/public/skrining` | publik, percobaan dialamatkan lewat token UUID |
| Dashboard sekolah | `GET /sekolah/dashboard` | Sekolah |
| Kelas, siswa, impor siswa | `/sekolah/kelas`, `/sekolah/siswa`, `/sekolah/siswa/impor` (`.xlsx` maks 5 MB) | Sekolah |
| Sesi skrining | `/sekolah/tes`, `/sekolah/sesi` (buat, ubah nama, akhiri, hapus) | Sekolah |
| Hasil dan ekspor PDF | `/sekolah/sesi/:id/hasil`, `/sekolah/hasil/:id`, ekspor PDF/ZIP | Sekolah |
| Dashboard | `/super-admin/dashboard` (`/stats`, `/activities`) | Super Admin |
| Kelola sekolah | `/super-admin/sekolah` | Super Admin |
| Monitoring sesi dan hasil | `/super-admin/sekolah/:id/sesi/...`, `POST /super-admin/sesi/:id/akhiri` | Super Admin |
| Ekspor massal CSV/JSON | `POST /super-admin/hasil/export` | Super Admin |
| Tes skrining | `/super-admin/tes-skrining`, beserta `/:id/pertanyaan`, `/:id/pemetaan`, `/:id/penilaian`, `/:id/interpretasi` | Super Admin |

Token login dikirim di body respons dan sebagai cookie HTTP-only `token`. Endpoint yang dilindungi menerima header `Authorization: Bearer <token>` atau cookie tersebut. Logout hanya lewat `POST /auth/logout`; prefix lama `/admin/...` sudah dihapus.

### Aturan hapus data

Data yang sudah dipakai skrining tidak bisa dihapus agar riwayat hasil anak tidak hilang. Nonaktifkan (`aktif: false`) sebagai gantinya.

| Data | Bisa dihapus bila |
|------|-------------------|
| Sekolah | belum punya sesi (kelas dan siswanya ikut terhapus), selain itu `409` |
| Tes skrining | belum dipakai sesi, belum punya hasil, dan pertanyaannya belum pernah dijawab, selain itu `400` |
| Sesi | belum ada peserta, selain itu `409` |

## Script

| Script | Fungsi |
|--------|--------|
| `npm run dev` | Menjalankan server dengan auto-reload |
| `npm start` | Menjalankan server tanpa auto-reload |
| `npm test` | Menjalankan seluruh test di `tests/` (`node:test` melalui `tsx`); test `tests/db` butuh MySQL menyala |
| `npm run test:db` | Menjalankan test database saja; setiap test di-rollback |
| `npm run test:screening` | Menjalankan test alur percabangan skrining saja |
| `npm run db:generate` | Membuat ulang Prisma Client |
| `npm run db:migrate` | Membuat dan menjalankan migrasi Prisma |
| `npm run db:seed` | Mengisi akun demo; aman dijalankan berulang |
| `npm run docker:up` | Menyalakan container MySQL dan phpMyAdmin |
| `npm run docker:down` | Mematikan container (data tetap tersimpan) |

## Dokumentasi & Pengujian API

- Referensi endpoint lengkap: [docs/api.md](docs/api.md).
- Keputusan desain, spesifikasi, dan rencana kerja ada di `docs/superpowers/`. Laporan test API otomatis: `docs/laporan-test-api-otomatis.pdf`.
- Koleksi Postman (bisa diimpor ke Hoppscotch) ada di folder `postman/` (lihat [panduan Postman](postman/README.md)).

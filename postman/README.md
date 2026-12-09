# Pengujian API

Koleksi: `capstone-backend.postman_collection.json` (format Postman v2.1).
Environment: `capstone-backend.postman_environment.json` (opsional, berisi `base_url`, `identifier`, `password`, `kode_sesi`).

## Impor

**Postman:** *Import* -> pilih file koleksi (dan environment bila ingin memakainya), lalu pilih environment **Capstone Backend - Local Environment** di pojok kanan atas.

**Hoppscotch:** *Collections* -> *Import* -> *Postman*. Script penyimpan variabel tidak terbawa, jadi isi `auth_token`, `token`, `siswa_id`, `tes_skrining_id`, `sekolah_id`, `kategori_id`, `tes_l1_id`, `tes_l2_id`, dan id lainnya secara manual dari respons sebelumnya.

## Persiapan

1. `npm run dev` (server di `http://localhost:5000`).
2. `npm run db:seed` bila akun demo belum ada.
3. Isi variabel `password` dengan nilai `SEED_PASSWORD` dari `.env` Anda. Bila environment aktif, isi di environment, karena nilai environment menimpa variabel koleksi dengan nama yang sama.

Variabel `password` sengaja dikosongkan di kedua file supaya sandi tidak ikut ter-commit.

## Isi koleksi

| Folder | Endpoint |
|---|---|
| Sistem | health check |
| Autentikasi | login, profil saya, logout |
| Referensi Wilayah | provinsi, kabupaten/kota, kecamatan (`/api/regions/*`) |
| Skrining Publik | 10 langkah, dari validasi kode sesi sampai pengiriman bagian lanjutan |
| Super Admin | dashboard (`/` + `/stats` + `/activities`), kelola sekolah (CRUD + sesi + detail hasil + ekspor massal), tes skrining, pertanyaan, pemetaan domain, penilaian, interpretasi |

## Folder Super Admin

1. Login dengan akun Super Admin (`identifier` = `superadmin@demo.test`).
2. Jalankan *Daftar Domain* dan *Daftar Tes Skrining* lebih dulu. Keduanya mengisi `kategori_id`, `tes_l1_id`, dan `tes_l2_id` yang dipakai request lain.
3. Request tulis (tambah, ubah, hapus) benar-benar mengubah database. Jalankan di database pengembangan.

### Kelola Sekolah: Tambah / Perbarui

Request **Tambah Sekolah** kini mengikuti form Informasi Sekolah + Informasi Akun Sekolah. Field wajib:

| Field | Aturan |
|---|---|
| `nama` | 3-150 karakter |
| `npsn` | tepat 8 digit angka |
| `alamat` | maks 255 |
| `provinsi` | maks 100 |
| `kabupaten_kota` | maks 100 (field JSON bisa `kabupaten_kota` atau `kabupatenKota`) |
| `kecamatan` | maks 100 |
| `email` | format email |
| `password` | minimal 6 karakter |

Sedangkan `aktif`, `username`, dan `kontak_telepon` opsional. Update (`PUT`/`PATCH`) bersifat parsial; bila `alamat`, `provinsi`, `kabupaten_kota`, atau `kecamatan` dikirim, nilainya tidak boleh kosong.

Tidak ada alias `/api/admin/...`; prefix tersebut mengembalikan 404. Logout hanya lewat `POST /api/auth/logout`.

## Menjalankan alur skrining

Jalankan folder *Skrining Publik* berurutan dari atas. Tiap request menyimpan nilai yang dibutuhkan request berikutnya, jadi tidak perlu salin-tempel token.

Pada langkah 5-6, ulangi *Daftar Pertanyaan* lalu *Simpan Jawaban* bergantian sampai `total_dijawab` sama dengan `total_soal`, baru kirim Skrining Awal. Variabel `kode_sesi` default `ABC123` mengikuti data seed; ganti bila memakai sesi lain.

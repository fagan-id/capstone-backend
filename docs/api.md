# Referensi API

Semua endpoint berada di bawah prefix `/api`, misalnya `http://localhost:5000/api/health`. Isi request dan respons berupa JSON, kecuali endpoint unggah dan unduh file yang disebut di tabel.

## Konvensi

### Autentikasi

1. `POST /auth/login` dengan body `{ "identifier": "...", "password": "..." }`. `identifier` berisi email (Super Admin atau Sekolah) atau username sekolah.
2. Respons berisi `data.token` dan `data.user`. Token yang sama juga dikirim sebagai cookie HTTP-only `token`, dengan masa berlaku `JWT_EXPIRES_IN` (bawaan `1d`).
3. Endpoint yang dilindungi menerima header `Authorization: Bearer <token>` atau cookie tersebut.
4. `GET /auth/me` mengembalikan profil pemilik token. `POST /auth/logout` menghapus cookie.

Kode akses di tabel:

| Akses | Arti |
|---|---|
| Publik | Tanpa token |
| Sekolah | Token role `SEKOLAH` dan akun sekolah masih aktif |
| Super Admin | Token role `SUPER_ADMIN` |

Tanpa token atau token tidak valid dijawab `401`. Role yang salah, atau akun sekolah yang dinonaktifkan, dijawab `403`.

Data milik sekolah lain diperlakukan seperti tidak ada dan dijawab `404`. Ini berlaku untuk akun Sekolah, yang hanya melihat data miliknya sendiri.

### Format respons

Berhasil:

```json
{ "success": true, "message": "...", "data": { } }
```

Gagal:

```json
{ "success": false, "message": "Pesan dalam Bahasa Indonesia." }
```

- `details` hanya muncul bila error membawa rincian tambahan.
- Pada `NODE_ENV=development`, error 5xx juga membawa `stack`.
- Body JSON yang rusak dijawab `400` dengan pesan "Format JSON pada body request tidak valid."

Kode status yang dipakai: `200`, `201` (data dibuat), `400` (validasi), `401`, `403`, `404`, `409` (bentrok data unik atau data masih dipakai), `503` (health check saat database mati), `500`.

### Paginasi

Endpoint daftar menerima `page` (bawaan 1) dan `limit` (bawaan 10, maksimal 100; dashboard aktivitas bawaan 5). Letak objek `pagination` berbeda per endpoint:

- Kebanyakan daftar meletakkannya di akar respons, sejajar dengan `data`: `{ success, message, pagination: { page, limit, total, totalPages }, data: [...] }`.
- `GET /super-admin/sekolah/:id/sesi/:sessionId` meletakkannya di dalam `data`.
- Dashboard aktivitas memakai nama field `total_items` dan `total_pages`.

Selalu periksa contoh respons di Postman bila ragu.

## Endpoint

### Umum

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/health` | Publik | `200` bila database terhubung, `503` bila tidak |
| POST | `/auth/login` | Publik | Body `identifier`, `password` |
| GET | `/auth/me` | Token apa pun | Profil pemilik token |
| POST | `/auth/logout` | Publik | Menghapus cookie `token` |
| GET | `/regions/provinces` | Publik | Query `search` opsional |
| GET | `/regions/regencies` | Publik | Query `provinceId` (wajib), `search` |
| GET | `/regions/districts` | Publik | Query `regencyId` (wajib), `search` |

Data wilayah dibaca dari `src/data/regions.json`. Id provinsi atau kabupaten yang tidak dikenal dijawab `404`.

### Skrining orang tua/wali (publik)

Alurnya: validasi kode sesi, pilih siswa, mulai, lalu isi Level 1. Bila ada domain yang terindikasi, lanjut ke tes Level 2. Setiap percobaan dialamatkan lewat `:token` (UUID) yang didapat dari `POST /mulai`.

| Method | Path | Keterangan |
|---|---|---|
| POST | `/public/skrining/sesi/validasi` | Body `kode`. Mengembalikan sesi, sekolah, dan `tes_skrining_id` |
| GET | `/public/skrining/sesi/:kode/siswa` | Cari siswa di sekolah pemilik sesi |
| GET | `/public/skrining/sesi/:kode/siswa/:siswa_id` | Konfirmasi satu siswa |
| POST | `/public/skrining/mulai` | Body `kode`, `siswa_id`, `nama_responden`, `hubungan_responden`, `nomor_hp_responden`, `persetujuan` |
| GET | `/public/skrining/:token/pertanyaan` | Pertanyaan Level 1 |
| PUT | `/public/skrining/:token/jawaban` | Simpan jawaban (`pertanyaan_id`, `opsi_jawaban_id`) |
| POST | `/public/skrining/:token/submit-level-1` | Menilai Level 1 per domain |
| GET | `/public/skrining/:token/tindak-lanjut` | Daftar tes Level 2 yang dibuka |
| GET | `/public/skrining/:token/tindak-lanjut/:tes_skrining_id/pertanyaan` | Pertanyaan satu tes Level 2 |
| POST | `/public/skrining/:token/tindak-lanjut/:tes_skrining_id/submit` | Kirim jawaban satu tes Level 2 |

### Sekolah

Semua path di bawah `/sekolah`, akses Sekolah.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/sekolah/dashboard` | Ringkasan dashboard sekolah |
| GET | `/sekolah/kelas` | Query `search`, `ringkasan` |
| GET | `/sekolah/kelas/ringkasan` | Ringkasan jumlah per kelas |
| POST | `/sekolah/kelas` | Body `nama` (maks 20 karakter). `tingkat` dan `tahun_ajaran` opsional |
| PATCH | `/sekolah/kelas/:id` | Ubah kelas |
| DELETE | `/sekolah/kelas/:id` | Hapus kelas |
| GET | `/sekolah/siswa` | Query `page`, `limit`, `search`, `kelas_id` |
| GET | `/sekolah/siswa/:id` | Detail siswa |
| POST | `/sekolah/siswa` | Body `nisn` (10 digit), `nama` (3-150), `kelas_id`, `jenis_kelamin` (`L`/`P`), `tanggal_lahir` opsional (tidak boleh di masa depan) |
| PATCH | `/sekolah/siswa/:id` | Ubah siswa |
| DELETE | `/sekolah/siswa/:id` | Hapus siswa |
| GET | `/sekolah/siswa/impor/template` | Unduh template `.xlsx` |
| POST | `/sekolah/siswa/impor/pratinjau` | Form-data `file` (`.xlsx`, maks 5 MB). Pratinjau tanpa menyimpan |
| POST | `/sekolah/siswa/impor` | Form-data `file`. Menyimpan siswa |
| GET | `/sekolah/tes` | Tes Level 1 yang aktif, untuk dropdown buat sesi |
| GET | `/sekolah/sesi` | Query `page`, `limit`, `status` (`aktif`/`selesai`), `search`, `tanggal_dari`, `tanggal_sampai`, `sort` (`asc`/`desc`, bawaan `desc`) |
| GET | `/sekolah/sesi/:id` | Detail sesi |
| POST | `/sekolah/sesi` | Body `nama` (3-150), `tes_skrining_id` (tes Level 1 aktif). Kode 6 karakter dibuat otomatis, status `aktif` |
| PATCH | `/sekolah/sesi/:id` | Hanya `nama`. Field lain ditolak `400` |
| POST | `/sekolah/sesi/:id/akhiri` | Status menjadi `selesai`. Tidak bisa dibuka lagi |
| DELETE | `/sekolah/sesi/:id` | `409` bila sudah ada peserta |
| GET | `/sekolah/sesi/:id/hasil` | Daftar hasil **yang sudah selesai**. Query `page`, `limit`, `search`, `tahap` (`level_1`/`level_1_dan_2`), `kelas_id`, `sort` |
| GET | `/sekolah/hasil/:id` | Detail hasil satu anak. `404` bila belum selesai |
| GET | `/sekolah/hasil/:id/ekspor` | PDF hasil satu anak |
| POST | `/sekolah/sesi/:id/hasil/ekspor` | ZIP berisi PDF per anak. Body `hasil_ids` opsional (kosong berarti semua yang selesai) |
| POST | `/sekolah/sesi/ekspor` | ZIP per sesi. Body `sesi_ids` (1-10 sesi) |

Detail hasil (`GET /sekolah/hasil/:id`) berisi:
- `siswa`, `sesi` (`kode`, `tanggal_pelaksanaan`), `responden` (termasuk `nomor_wa` dalam format `62...`)
- `status`, `kesimpulan`, `perlu_tindak_lanjut` (`true` bila ada domain Level 1 yang terindikasi)
- `teks_level_1` (`arti` dan `rekomendasi`; `rekomendasi` bernilai `null` bila tidak perlu tindak lanjut)
- `hasil_kategori[]` per domain: `skor_tertinggi`, `skor_tertinggi_teks`, `ambang_batas`, `terindikasi`, `deskripsi`, `rekomendasi`
- `hasil_tes[]` khusus Level 2: `total_skor`, `skor_prorata`, `rata_rata`, `t_score`, `kategori_hasil`
- `jawaban[]`

Kelas siswa di hasil adalah kelas **saat ini**, bukan kelas saat skrining.

### Super Admin

Semua path di bawah `/super-admin`, akses Super Admin.

**Dashboard**

| Method | Path | Keterangan |
|---|---|---|
| GET | `/super-admin/dashboard` | Statistik dan aktivitas sekaligus |
| GET | `/super-admin/dashboard/stats` | Statistik KPI saja |
| GET | `/super-admin/dashboard/activities` | Feed aktivitas. Query `page`, `limit` (bawaan 5), `kategori` (`semua`/`sekolah`/`tes`/`sesi`) |

Aktivitas dibaca dari tabel `activity_logs`. Selama tabel itu masih kosong, feed disusun dari data sekolah, tes, dan sesi.

**Kelola sekolah**

| Method | Path | Keterangan |
|---|---|---|
| GET | `/super-admin/sekolah` | Query `page`, `limit`, `search`, `status`, `sortBy`, `sortOrder` |
| GET | `/super-admin/sekolah/:id` | Detail sekolah. `password_hash` tidak pernah dikirim |
| POST | `/super-admin/sekolah` | Lihat aturan di bawah |
| PUT / PATCH | `/super-admin/sekolah/:id` | Field sama, semuanya opsional. Password kosong berarti tidak diubah |
| DELETE | `/super-admin/sekolah/:id` | Hanya sekolah yang **belum punya sesi**, beserta kelas dan siswanya. `409` bila sudah ada sesi; nonaktifkan dengan `aktif: false` sebagai gantinya |

Aturan body `POST /super-admin/sekolah`:

| Field | Aturan |
|---|---|
| `nama` | Wajib, 3-150 karakter |
| `npsn` | Wajib, 8 digit |
| `alamat` | Wajib, maks 255 |
| `provinsi`, `kabupaten_kota`, `kecamatan` | Wajib, teks maks 100. Tidak dicocokkan dengan data `/regions` |
| `email` | Wajib, maks 191 |
| `password` | Wajib, minimal 6 |
| `username` | Opsional, 3-50 karakter tanpa `@`. Dibuat otomatis bila kosong |
| `kontak_telepon` | Opsional, maks 20 |
| `aktif` | Opsional, boolean |

Email, NPSN, dan username yang sudah dipakai dijawab `409`.

**Monitoring sesi dan hasil (read-only)**

| Method | Path | Keterangan |
|---|---|---|
| GET | `/super-admin/sekolah/:id/sesi` | Sesi satu sekolah. Query `page`, `limit`, `search` (nama/kode), `status` (`menunggu`/`aktif`/`selesai`), `sortBy` (`tanggal`/`created_at`/`nama`), `sortOrder` |
| GET | `/super-admin/sekolah/:id/sesi/:sessionId` | Ringkasan Level 1 dan 2, `kelas_tersedia`, dan daftar peserta. Query `page`, `limit`, `search` (nama/NISN), `status` (`selesai`/`belum_selesai`), `tahap` (`level_1`/`level_2`/`selesai`/`perlu_tindak_lanjut`/`tidak_perlu_tindak_lanjut`), `kelas_id`, `kelas` |
| GET | `/super-admin/sekolah/:id/sesi/:sessionId/siswa/:studentId` | Detail hasil satu siswa. `studentId` adalah id siswa, bukan id hasil |
| POST | `/super-admin/sesi/:id/akhiri` | Mengakhiri sesi sekolah mana pun |
| POST | `/super-admin/hasil/export` | Ekspor massal, lihat di bawah |

Alias berbahasa Inggris juga tersedia: `/sekolah/:id/sessions/...`, `.../students/:studentId`, dan `/super-admin/results/export`.

Detail siswa versi Super Admin memakai format yang sama dengan detail Sekolah, tetapi **tanpa** data berikut:
- `responden` dan `kesimpulan`
- `hasil_kategori[].rekomendasi` dan `hasil_tes[].rekomendasi_hasil`
- `teks_level_1.rekomendasi` (hanya `arti` yang dikirim)

Detail Super Admin juga menampilkan hasil yang belum selesai.

Ekspor massal (`POST /super-admin/hasil/export`):

- Body:

  | Field | Aturan |
  |---|---|
  | `sessionIds` (atau `sesi_ids`) | 1-100 id sesi, duplikat dibuang |
  | `schoolId` (atau `sekolah_id`) | Opsional, membatasi ke satu sekolah |
  | `format` | `csv` (bawaan) atau `json` |

- Satu saja id sesi yang tidak ditemukan, atau bukan milik `schoolId`, membuat permintaan dijawab `404` beserta daftar id yang hilang.
- CSV dikirim sebagai lampiran `hasil-skrining-export-YYYY-MM-DD.csv`. Formatnya UTF-8 dengan BOM dan baris CRLF, jadi bisa langsung dibuka di Excel.
- Kolom CSV: Sekolah, NPSN, Sesi, Kode Sesi, Tanggal Pelaksanaan, NISN, Nama Siswa, Kelas, Status, Perlu Tindak Lanjut (`Ya`/`Tidak`/`Belum Dinilai`), Domain Terindikasi, Hasil Level 2.
- Sel yang diawali `=`, `+`, `-`, atau `@` diberi awalan `'` supaya tidak dijalankan sebagai rumus.
- Excel membuang nol di depan NISN, kecuali kolomnya diimpor sebagai teks.

**Tes skrining**

| Method | Path | Keterangan |
|---|---|---|
| GET | `/super-admin/tes-skrining` | Query `page`, `limit`, `search`, `level`, `status`, `sortBy`, `sortOrder` |
| GET | `/super-admin/tes-skrining/kategori` | Daftar domain (kategori asesmen) |
| POST | `/super-admin/tes-skrining` | Body `nama` (3-150), `level` (1/2), `jenjang` (maks 50), `deskripsi`, `aktif`. Tes Level 2 juga wajib `kategori_asesmen_id` |
| GET | `/super-admin/tes-skrining/:id` | Overview tes |
| PUT / PATCH | `/super-admin/tes-skrining/:id` | Ubah overview |
| DELETE | `/super-admin/tes-skrining/:id` | Hanya tes draf. `400` bila sudah dipakai sesi, sudah punya hasil, atau pertanyaannya sudah dijawab; nonaktifkan dengan `aktif: false` sebagai gantinya |

Tab pertanyaan (`/super-admin/tes-skrining/:id/pertanyaan`):

| Method | Path | Keterangan |
|---|---|---|
| GET | `/` | Query `page`, `limit`, `search`, `kategori_id`, `status` |
| GET | `/opsi-pemicu` | Kandidat pertanyaan/opsi pemicu percabangan |
| PATCH | `/urutan` | Body `urutan: [{ id, nomor_urut }]` |
| POST | `/` | Body `teks` (min 3), `kategori_asesmen_id` (wajib untuk Level 1), `tipe_jawaban` (`skala`/`ya_tidak`), `opsi_jawaban[]` (min 2: `label` maks 10, `teks` maks 255, `skor` 0-255, `urutan`), `kondisi_pemicu` opsional |
| GET | `/:pertanyaanId` | Detail pertanyaan |
| PUT / PATCH | `/:pertanyaanId` | Ubah sebagian |
| DELETE | `/:pertanyaanId` | Hapus pertanyaan |

`skor: null` (misalnya untuk opsi "Tidak tahu") hanya diterima pada tes Level 2. Pada Level 1 skor wajib berupa angka, karena skor dibandingkan dengan ambang batas domain.

Tab pemetaan (`/super-admin/tes-skrining/:id/pemetaan`):

| Method | Path | Keterangan |
|---|---|---|
| GET | `/` | Pemetaan domain Level 1 ke tes Level 2 |
| GET | `/opsi-tes-level-2` | Pilihan tes Level 2 |
| PUT / PATCH | `/` | Body `pemetaan` atau `items` |

Tab penilaian (`/super-admin/tes-skrining/:id/penilaian`):

| Method | Path | Keterangan |
|---|---|---|
| GET | `/` | Level 1: aturan per domain. Level 2: rentang skor dan tabel konversi T-Score |
| PUT / PATCH | `/:aturanId` | Level 1, `aturanId` adalah id domain. Body `ambang_batas` (0-255) atau `kondisi_pemicu` (misalnya `">= 2"`), `operator` opsional |
| POST | `/` | Level 2: tambah rentang (`skor_min`, `skor_max`, `kategori`, `urutan`). Rentang yang tumpang tindih ditolak |
| PATCH | `/` | Level 2: ubah banyak rentang sekaligus |
| DELETE | `/:aturanId` | Level 2: hapus rentang |

`nilai_pemicu` tidak lagi diterima sebagai input. Daftar opsi pemicu di respons dihitung dari opsi yang skornya mencapai `ambang_batas`.

Tab interpretasi (`/super-admin/tes-skrining/:id/interpretasi`):

| Method | Path | Keterangan |
|---|---|---|
| GET | `/` | Daftar interpretasi |
| GET | `/:interpretasiId` | Detail |
| PUT / PATCH | `/:interpretasiId` | Body `deskripsi`, `rekomendasi`, `memenuhi`, `belum_memenuhi`, `kondisi` |
| DELETE | `/:interpretasiId` | Mengembalikan teks ke bawaan |

## Yang sengaja tidak ada

- Prefix alias `/admin/...` dihapus dan dijawab `404`.
- `POST /super-admin/logout` dihapus. Pakai `POST /auth/logout`.
- Status sesi `menunggu` tidak dipakai oleh alur Sekolah. Sesi langsung `aktif` saat dibuat.

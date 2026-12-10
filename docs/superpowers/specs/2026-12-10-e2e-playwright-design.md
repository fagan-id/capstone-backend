# Desain: Pengujian E2E dengan Playwright dan Laporan PDF

Tanggal: 2026-12-10. Status: disetujui user (2026-12-10), sedang dikerjakan sesuai `docs/superpowers/plans/2026-12-10-e2e-playwright.md`.

## Tujuan

Menghasilkan dokumentasi pengujian end-to-end untuk laporan capstone, dalam bentuk PDF. Pengujian mencakup seluruh alur aplikasi lewat API sungguhan ke database dev. Hasil yang diharapkan: satu perintah menjalankan semua skenario dan menghasilkan PDF siap lampir.

## Sasaran

- Memakai Playwright Test, fitur API testing (`request` fixture), tanpa membuka browser.
- Server dinyalakan sebagai proses terpisah oleh Playwright (`webServer` menjalankan `npm start`), sama seperti saat server berjalan sungguhan.
- Menggantikan `scripts/test-e2e-live.js` milik Farhan. Ke-21 langkahnya dipindahkan dengan pengecekan isi respons yang benar, lalu file lama dihapus.
- Mencakup seluruh alur (lihat "Skenario").
- PDF dengan format baru, disusun memakai pdfmake (sudah dipakai untuk ekspor PDF sekolah).

## Bukan sasaran

- Tidak menguji frontend atau UI.
- Tidak mengikuti format `docs/laporan-test-api-otomatis.pdf`.
- Tidak menggantikan `npm test`. Unit test dan DB test tetap di `node:test`.
- Tidak berjalan di CI. Perintah ini dijalankan manual di mesin pengembang.

## Yang harus dihindari

- Laporan yang tercatat PASS padahal isi respons tidak diperiksa. Kasus seperti langkah 13 dan 16 milik Farhan, yang mencetak `undefined` tetapi tetap PASS, tidak boleh terjadi lagi.
- Password tertulis di kode. Password demo dibaca dari `SEED_PASSWORD` di `.env`, dan test langsung gagal dengan pesan jelas bila variabel itu kosong.
- Menjalankan e2e bersamaan dengan `npm test`, karena keduanya memakai database yang sama.

## Batasan dan keputusan user

- Database: memakai database dev yang ada (`DB_NAME` di `.env`).
- **Sebelum** test: `npx prisma migrate reset --force` lalu `npm run db:seed`. Semua isi database dev dihapus; user sudah menyetujui ini.
- **Setelah** test: reset dan seed sekali lagi, supaya database kembali bersih.
- Cara membuat PDF: hasil JSON dari Playwright disusun menjadi PDF dengan pdfmake.

## Pendekatan

| Pendekatan | Ringkasan | Kelebihan / kekurangan |
|---|---|---|
| **A. Playwright + server terpisah** (dipilih) | `globalSetup` melakukan reset dan seed; `webServer` menjalankan `npm start`; reporter JSON; script pdfmake | Paling mendekati pemakaian nyata. Sedikit lebih lambat karena server dinyalakan sebagai proses tersendiri |
| B. Playwright + server di dalam proses test | Seperti script Farhan, server dinyalakan di dalam proses | Lebih cepat, tetapi tidak menguji `npm start` dan pembacaan `.env` |
| C. Tetap `node:test` + pembuat PDF | Tanpa Playwright | Dibuang karena user meminta Playwright |

User memilih A.

## Susunan

```
playwright.config.js        webServer, baseURL, reporter json + list, globalSetup/globalTeardown, workers: 1
e2e/
  setup.js                  migrate reset --force + seed
  teardown.js               migrate reset --force + seed
  helpers.js                login(request, peran), assert envelope sukses, baca SEED_PASSWORD
  01-sistem-auth.spec.js
  02-super-admin.spec.js
  03-sekolah-data.spec.js
  04-sesi-orang-tua.spec.js
  05-hasil-ekspor.spec.js
  06-monitoring-super-admin.spec.js
scripts/laporan-e2e.js      e2e-results/hasil.json -> docs/laporan-e2e.pdf
```

Perintah baru: `npm run test:e2e` menjalankan Playwright lalu `scripts/laporan-e2e.js`. PDF tetap dibuat walaupun ada test yang gagal, karena kegagalan juga harus terdokumentasi. Exit code mengikuti hasil Playwright.

Alur dalam satu file saling bergantung (misalnya id sesi yang dibuat dipakai langkah berikutnya), jadi tiap file memakai `test.describe.configure({ mode: "serial" })`, dan `workers: 1` agar file dijalankan berurutan. Langkah di dalam satu skenario ditulis dengan `test.step()` supaya muncul sebagai baris tersendiri di laporan.

## Skenario

1. **Sistem dan autentikasi**: health; login Super Admin dan Sekolah (dengan email, lalu username); `/auth/me`; login dengan password salah (`401`); endpoint terlindungi tanpa token (`401`); token Sekolah ke rute Super Admin (`403`); rute lama `/admin/...` (`404`); logout.
2. **Super Admin**:
   - dashboard, `/stats`, `/activities`;
   - wilayah (provinsi, kabupaten/kota, kecamatan);
   - kelola sekolah: daftar, tambah, detail, ubah, NPSN ganda (`409`), hapus sekolah tanpa sesi (`200`), hapus sekolah demo yang sudah punya sesi (`409`);
   - tes skrining: daftar, domain, detail, keempat tab, hapus tes yang sudah dipakai (`400`);
   - penilaian: menolak `nilai_pemicu` saja (`400`);
   - pertanyaan Level 1 dengan `skor: null` (`400`).
3. **Data sekolah**: dashboard sekolah; kelas (tambah, daftar, ringkasan, ubah); siswa (tambah, NISN tidak valid `400`, daftar dengan pencarian, detail, ubah); impor Excel (unduh template, pratinjau, simpan).
4. **Sesi dan orang tua**:
   - Sekolah memilih tes Level 1, membuat sesi, lalu mengubah nama sesi. Mengubah field selain nama ditolak (`400`).
   - Orang tua memvalidasi kode, mencari siswa, mengonfirmasi, mulai, mengambil pertanyaan, menjawab, dan mengirim Level 1. Jawaban dipilih supaya minimal satu domain terindikasi.
   - Orang tua membuka daftar tindak lanjut, mengerjakan satu tes Level 2, lalu mengirimnya.
   - Siswa kedua menjawab Level 1 tanpa domain terindikasi.
5. **Hasil dan ekspor sekolah**:
   - Daftar hasil sesi, dengan filter `tahap`.
   - Detail hasil:
     - `perlu_tindak_lanjut` bernilai true untuk siswa pertama dan false untuk siswa kedua;
     - `nomor_wa` diawali `62`;
     - `hasil_tes` berisi Level 2.
   - Ekspor PDF satu anak (`application/pdf`), ZIP satu sesi, dan ZIP banyak sesi.
   - Sekolah mengakhiri sesi, lalu kode sesi itu dicoba lagi oleh orang tua (hasil yang diharapkan mengikuti perilaku aplikasi saat ini).
   - Menghapus sesi yang sudah ada pesertanya ditolak (`409`).
6. **Monitoring Super Admin**:
   - Daftar sesi sekolah demo dan detail sesi (ringkasan Level 1 dan 2).
   - Detail siswa tanpa `responden`, `kesimpulan`, dan `rekomendasi`.
   - Ekspor CSV, dengan pengecekan BOM dan header kolom.
   - Ekspor JSON.
   - Ekspor dengan satu id sesi yang tidak ada ditolak (`404`).
   - Super Admin mengakhiri sesi lain.

Setiap langkah memeriksa status HTTP **dan** minimal satu isi respons yang berarti, misalnya field, jumlah, atau tipe konten.

## Isi PDF

1. Sampul: judul, nama aplikasi, tanggal dan jam pengujian.
2. Identitas pengujian: commit git (hash dan pesan), branch, versi Node, versi Playwright, nama database, URL server.
3. Ringkasan: total skenario dan langkah, jumlah lulus, gagal, dan dilewati, serta durasi total.
4. Tabel skenario per file: nama, jumlah langkah, status, durasi.
5. Rincian per skenario, berupa tabel langkah: nama langkah (memuat method dan endpoint), status, durasi.
6. Daftar kegagalan: nama langkah dan pesan error. Ditulis "Tidak ada kegagalan" bila semua lulus.
7. Catatan: database di-reset sebelum dan sesudah pengujian, dan data yang dipakai adalah data seed.

## Keputusan pelaksana (hasil pemeriksaan rancangan)

- **Data antar file:** file 05 dan 06 tidak menyimpan data di variabel. Variabel itu hilang ketika Playwright memulai ulang worker setelah ada test yang gagal. Sebagai gantinya, data dicari ulang lewat API memakai nama sesi yang dibuat file 04.
- **PDF tetap dibuat walau test gagal:** `npm run test:e2e` memanggil satu script pembungkus. Script itu menjalankan Playwright, lalu membuat PDF, lalu keluar dengan exit code Playwright. Penggabungan `a && b` tidak dipakai, karena di Windows (cmd) langkah PDF akan terlewat kalau ada test yang gagal.
- **"Super Admin mengakhiri sesi lain"** dijalankan pada sesi seed `ABC123`.
- **Seed setelah reset:** `npm run db:seed` selalu dijalankan secara eksplisit. Ini aman walaupun Prisma 7 sudah menjalankan seed saat reset, karena seed boleh dijalankan berulang.
- **Domain dengan tes Level 2:** dari seed, Somatik, Tidur, Inatensi, dan domain lain punya tes Level 2. Psikosis, Berulang, dan Bunuh diri tidak punya. Jawaban orang tua diarahkan ke domain yang punya tes Level 2.
- **Dependency:** `@playwright/test` ditambahkan sebagai devDependency. Browser tidak diunduh.

## Diserahkan ke pelaksana

- Nama dan urutan langkah yang persis, serta pilihan jawaban orang tua yang memicu domain tertentu (lihat `prisma/seedData.js` dan `prisma/seedContoh.js`).
- Tata letak PDF (font bawaan pdfmake, ukuran A4).
- Lokasi file hasil: `e2e-results/` dimasukkan ke `.gitignore`. `docs/laporan-e2e.pdf` ditimpa setiap kali test dijalankan, dan user yang memutuskan apakah file itu di-commit.

## Risiko

- `migrate reset` membutuhkan hak DROP/CREATE pada user database. Kalau tidak punya, test berhenti di setup dengan pesan error dari Prisma.
- Port 5000 harus kosong. `reuseExistingServer` dimatikan supaya test tidak memakai server dev yang mungkin sedang berjalan dengan kode lama.

# E2E Playwright dan Laporan PDF — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Satu perintah `npm run test:e2e` menguji seluruh alur API ke database dev dan menghasilkan `docs/laporan-e2e.pdf`.

**Architecture:** Playwright Test (API testing, tanpa browser). `globalSetup`/`globalTeardown` mereset dan meng-seed database. `webServer` menjalankan `npm start`. Reporter JSON ditulis ke `e2e-results/hasil.json`, lalu `scripts/laporan-e2e.js` menyusun PDF dengan pdfmake. Script pembungkus `scripts/jalankan-e2e.js` menjalankan keduanya dan keluar dengan exit code Playwright.

**Tech Stack:** Node 22 ESM, Express 5, Prisma 7, MySQL, `@playwright/test` (devDependency baru), pdfmake 0.3.16 dan exceljs (sudah terpasang).

**Spec:** `docs/superpowers/specs/2026-12-10-e2e-playwright-design.md`

## Global Constraints

- Hanya user yang commit. Setiap task diakhiri dengan berhenti untuk review, tanpa `git commit`.
- Password demo dibaca dari `process.env.SEED_PASSWORD`. Bila kosong, `e2e/helpers.js` melempar `Error("SEED_PASSWORD wajib diisi di .env untuk test e2e.")`. Tidak boleh ada password cadangan yang ditulis di kode.
- Tidak mengunduh browser Playwright. Hanya fixture `request` yang dipakai.
- `workers: 1`, `fullyParallel: false`. Setiap file spec memakai `test.describe.configure({ mode: "serial" })`.
- `webServer`: `command: "npm start"`, `url: "http://127.0.0.1:5000/api/health"`, `reuseExistingServer: false`, `timeout: 60_000`. `use.baseURL: "http://127.0.0.1:5000"`.
- Reporter: `[["list"], ["json", { outputFile: "e2e-results/hasil.json" }]]`.
- Database direset sebelum dan sesudah test dengan `npx prisma migrate reset --force` lalu `npm run db:seed`, lewat `execSync` dengan `stdio: "inherit"`.
- Setiap langkah memeriksa status HTTP **dan** minimal satu isi respons. Langkah ditulis dengan `test.step("<METHOD> <path>: <keterangan>", ...)`.
- File spec memakai akhiran `.spec.js` di folder `e2e/`, supaya tidak ikut terambil oleh `npm test` (polanya `tests/**/*.test.js`).
- Data antar file tidak disimpan di variabel modul. File 05 dan 06 mencari sesi lewat API berdasarkan nama `SESI_E2E` dari `e2e/helpers.js`.

## Review Focus

- **`SEED_PASSWORD` kosong atau salah.** Test harus gagal di login dengan pesan yang jelas, bukan `401` tanpa petunjuk. Task 1 menguji helper ini.
- **Port 5000 sedang dipakai `npm run dev`.** Playwright gagal menyalakan server. Pesan ini harus tercatat di README (Task 8).
- **Test gagal di tengah jalan.** PDF tetap dibuat dan mencantumkan kegagalannya. Task 7 menguji `susunDokumen` dengan fixture yang berisi langkah gagal dan test yang dilewati.
- **JSON Playwright tanpa `steps`, atau dengan suite bersarang** (`describe` di dalam file). Parser harus menelusuri suite secara rekursif. Task 7 menguji suite bersarang.
- **Pilihan jawaban orang tua tidak memicu domain yang punya tes Level 2.** Task 4 memeriksa bahwa `submit-level-1` mengembalikan `jumlah_instrumen_lanjutan >= 1` sebelum masuk ke Level 2.

---

### Task 1: Kerangka Playwright, setup database, dan skenario sistem/auth

**Files:**
- Modify: `package.json` (devDependency `@playwright/test`, script `"test:e2e": "node scripts/jalankan-e2e.js"`)
- Modify: `.gitignore` (tambah `e2e-results/`, `test-results/`, `playwright-report/`)
- Create: `playwright.config.js`, `e2e/setup.js`, `e2e/teardown.js`, `e2e/helpers.js`, `e2e/01-sistem-auth.spec.js`
- Create: `scripts/jalankan-e2e.js` (di task ini hanya menjalankan Playwright; pembuatan PDF ditambahkan di Task 7)
- Test: `tests/e2eHelpers.test.js`

**Interfaces:**
- Produces, di `e2e/helpers.js`:
  - `passwordSeed(): string`
  - `async login(request, identifier: string): Promise<string>` (token)
  - `async harapSukses(res, status = 200): Promise<object>`: memeriksa status, `body.success === true`, lalu mengembalikan body
  - `auth(token): { headers: { Authorization: string } }`
  - Konstanta: `AKUN = { superAdmin: "superadmin@demo.test", sekolah: "sekolah@demo.test", sekolahUsername: "sd_demo" }`, `SESI_E2E = "Sesi E2E Playwright"`, `KODE_SEED = "ABC123"`

Langkah:

- [ ] **Step 1: Tulis test yang gagal** di `tests/e2eHelpers.test.js`
  - `passwordSeed melempar bila SEED_PASSWORD kosong`: hapus `process.env.SEED_PASSWORD`, lalu harapkan `/SEED_PASSWORD wajib diisi/`. Kembalikan nilai env di `finally`.
  - `passwordSeed mengembalikan nilai env`.
- [ ] **Step 2:** Jalankan `npx tsx --test tests/e2eHelpers.test.js`. Hasil yang diharapkan: FAIL karena modul belum ada.
- [ ] **Step 3:** Pasang dependency dengan `npm install -D @playwright/test`. Sebelum menulis kode, periksa API `request` fixture dan `multipart` di Context7 (`/websites/playwright_dev`). Tulis `e2e/helpers.js`. File ini tidak boleh meng-import `@playwright/test`, supaya bisa diuji dengan `node:test`; `harapSukses` cukup memakai `node:assert/strict`.
- [ ] **Step 4:** Jalankan test helper. Hasil yang diharapkan: PASS.
- [ ] **Step 5:** Tulis `playwright.config.js` sesuai Global Constraints. Panggil `process.loadEnvFile()` di bagian atas file, supaya `SEED_PASSWORD` terbaca. Isi `testDir: "e2e"`, `globalSetup: "./e2e/setup.js"`, `globalTeardown: "./e2e/teardown.js"`. Isi `setup.js` dan `teardown.js` sama: masing-masing mengekspor satu fungsi default yang menjalankan reset lalu seed.
- [ ] **Step 6:** Tulis `e2e/01-sistem-auth.spec.js` dengan langkah-langkah berikut:
  - `GET /api/health`: 200, `data.status === "OK"`, `data.database === "terhubung"`.
  - Login Super Admin dengan email: 200, `data.role === "SUPER_ADMIN"`, token tidak kosong.
  - Login Sekolah dengan username `sd_demo`: 200, `data.role === "SEKOLAH"`.
  - Login dengan password salah: 401, `success === false`.
  - `GET /api/auth/me` dengan token Super Admin: 200, `data.user.email === AKUN.superAdmin`.
  - `GET /api/super-admin/sekolah` tanpa token: 401.
  - `GET /api/super-admin/sekolah` dengan token Sekolah: 403.
  - `GET /api/admin/dashboard`: 404.
  - `POST /api/auth/logout`: 200, dan header `set-cookie` berisi `token=;`.
- [ ] **Step 7:** Tulis `scripts/jalankan-e2e.js`. Jalankan `spawnSync("npx", ["playwright", "test"], { stdio: "inherit", shell: true })`, lalu `process.exit(status ?? 1)`.
- [ ] **Step 8:** Jalankan `npm run test:e2e`. Hasil yang diharapkan: output reset dan seed muncul, semua langkah 01 PASS, dan `e2e-results/hasil.json` terbentuk.
- [ ] **Step 9:** Jalankan `npm test`. Hasil yang diharapkan: semua lulus dan tidak ada file `e2e/` yang ikut terambil. Berhenti untuk review.

### Task 2: Skenario Super Admin (`e2e/02-super-admin.spec.js`)

**Interfaces:**
- Consumes: `login`, `harapSukses`, `auth`, `AKUN` dari Task 1.

Langkah:

- [ ] **Step 1:** Tulis spec. Satu `beforeAll` melakukan login Super Admin. Langkah-langkahnya:
  - `GET /dashboard`: `data.kpi_cards.length === 4`.
  - `GET /dashboard/stats`: `data.statistik.total_sekolah >= 1`.
  - `GET /dashboard/activities?limit=5`: `data` atau `data.aktivitas_terbaru` berupa array. Lihat bentuknya di controller.
  - `GET /api/regions/provinces`: array tidak kosong.
  - Ambil id provinsi pertama, lalu `regencies?provinceId=`, lalu `districts?regencyId=`: masing-masing array tidak kosong.
  - `regencies?provinceId=99999`: 404.
  - `GET /super-admin/sekolah`: `pagination.total >= 1`.
  - `POST /super-admin/sekolah` dengan NPSN acak 8 digit, provinsi/kabupaten/kecamatan diisi dari hasil regions, dan email `e2e_<npsn>@uji.sch.id`: 201. `data.password_hash` harus `undefined`.
  - `GET /:id`: nama cocok.
  - `PATCH /:id` dengan `{ aktif: false }`: `data.aktif === false`.
  - `POST` dengan NPSN yang sama: 409.
  - `DELETE /:id` untuk sekolah uji: 200.
  - Cari id sekolah demo lewat `GET /sekolah?search=SD Demo`, lalu `DELETE` sekolah itu: 409 dengan pesan `/Nonaktifkan/`.
  - `GET /tes-skrining`: ambil tes Level 1 (`level === 1`).
  - `GET /tes-skrining/kategori`: 12 domain.
  - `GET /tes-skrining/:id`, lalu keempat tab: masing-masing 200, dengan `data` tidak kosong atau `data.aturan` berupa array.
  - `DELETE /tes-skrining/:idLevel1`: 400 dengan pesan `/Nonaktifkan/`.
  - `PATCH /tes-skrining/:idLevel1/penilaian/:idDomain` dengan body `{ nilai_pemicu: ["Tidak"] }`: 400.
  - `POST /tes-skrining/:idLevel1/pertanyaan` dengan opsi `skor: null`: 400 dengan pesan `/wajib berupa angka pada tes Level 1/`.
- [ ] **Step 2:** Jalankan `npx playwright test e2e/02-super-admin.spec.js`. Hasil yang diharapkan: PASS. Setup tetap mereset database. Berhenti untuk review.

### Task 3: Skenario data sekolah (`e2e/03-sekolah-data.spec.js`)

**Interfaces:**
- Produces: kelas `"5E2E"`, siswa `{ nisn: "9900000001", nama: "Raka E2E" }` dan `{ nisn: "9900000002", nama: "Salsa E2E" }`, yang dipakai Task 4.

Langkah:

- [ ] **Step 1:** Tulis spec dengan login Sekolah. Langkah-langkahnya:
  - `GET /sekolah/dashboard`: 200.
  - `POST /sekolah/kelas { nama: "5E2E" }`: 201.
  - `GET /kelas?search=5E2E`: ditemukan.
  - `GET /kelas/ringkasan`: 200.
  - `PATCH /kelas/:id`: nama diubah lalu dikembalikan ke `"5E2E"`.
  - `POST /siswa` untuk kedua siswa di kelas itu: 201.
  - `POST /siswa` dengan `nisn: "123"`: 400 dengan pesan `/10 digit/`.
  - `GET /siswa?search=Raka`: total 1.
  - `GET /siswa/:id`, lalu `PATCH /siswa/:id` dengan `tanggal_lahir`: 200.
  - `GET /siswa/impor/template`: content-type xlsx.
  - Isi template dengan exceljs berupa satu baris `["Tari E2E", "9900000003", "5E2E", "P"]`. Header ada di baris 1, mengikuti `KOLOM` di `src/services/sekolah/sekolahImporSiswa.js`. Lalu `POST /siswa/impor/pratinjau` (multipart `file`): satu baris valid.
  - `POST /siswa/impor` dengan file yang sama: 1 siswa tersimpan.
  - `GET /siswa?search=Tari`: total 1.
- [ ] **Step 2:** Jalankan spec 03. Hasil yang diharapkan: PASS. Berhenti untuk review.

### Task 4: Skenario sesi dan orang tua (`e2e/04-sesi-orang-tua.spec.js`)

**Interfaces:**
- Consumes: siswa Raka dan Salsa dari Task 3, `SESI_E2E`.
- Produces: sesi bernama `SESI_E2E` dengan dua hasil selesai. Raka terindikasi Inatensi dan sudah menyelesaikan Level 2. Salsa tidak terindikasi.

Langkah:

- [ ] **Step 1:** Tulis spec dengan langkah-langkah berikut:
  - Sekolah: `GET /sekolah/tes` dan pilih tes pertama.
  - `POST /sekolah/sesi { nama: SESI_E2E + " draf", tes_skrining_id }`: 201, `data.kode` berupa 6 karakter, `status === "aktif"`.
  - `PATCH { nama: SESI_E2E }`: nama berubah.
  - `PATCH { status: "selesai" }`: 400.
  - Fungsi lokal `isiLevel1(request, kode, nisn, pilih)`:
    - `POST /public/skrining/sesi/validasi`
    - `GET /sesi/:kode/siswa?search=<nisn>`
    - `GET /sesi/:kode/siswa/:id`
    - `POST /mulai` dengan `{ kode, siswa_id, nama_responden: "Orang Tua E2E", hubungan_responden: "orang_tua", nomor_hp_responden: "081200000001", persetujuan: true }`
    - `GET /:token/pertanyaan`
    - `PUT /:token/jawaban` untuk setiap butir, dengan `opsi_jawaban_id = pilih(butir).id`
    - `POST /:token/submit-level-1`
    - Fungsi ini mengembalikan `{ token, submit }`.
  - Raka: `pilih = (b) => b.nomor_urut === 4 ? b.opsi_jawaban[2] : b.opsi_jawaban[0]`. Opsi indeks 2 adalah "Ringan" (skor 2), sehingga Inatensi (ambang 1) terindikasi. Indeks 0 bernilai skor 0, termasuk "Tidak" pada butir ya_tidak. Harapkan `submit.data.jumlah_instrumen_lanjutan >= 1` dan `selesai === false`.
  - Raka, Level 2: `GET /:token/tindak-lanjut` dan ambil instrumen berstatus `aktif`. `GET .../:tes_skrining_id/pertanyaan`, jawab semua butir dengan `opsi_jawaban[0]`, lalu `POST .../submit`. Harapkan `data.selesai === true`. Ulangi selama `sisa_instrumen > 0`.
  - Salsa: semua butir `opsi_jawaban[0]`. Harapkan `selesai === true` dan `total_domain_terindikasi === 0`.
- [ ] **Step 2:** Jalankan spec 03 dan 04 bersamaan. Hasil yang diharapkan: PASS. Berhenti untuk review.

### Task 5: Skenario hasil dan ekspor sekolah (`e2e/05-hasil-ekspor.spec.js`)

**Interfaces:**
- Consumes: sesi `SESI_E2E`, dicari lewat `GET /sekolah/sesi?search=`.

Langkah:

- [ ] **Step 1:** Tulis spec dengan langkah-langkah berikut:
  - `GET /sekolah/sesi/:id/hasil`: `pagination.total === 2`.
  - Filter `?tahap=level_1_dan_2`: hanya Raka.
  - Filter `?tahap=level_1`: hanya Salsa.
  - Detail Raka:
    - `perlu_tindak_lanjut === true`
    - `teks_level_1.rekomendasi` tidak kosong
    - `responden.nomor_wa` diawali `"62"`
    - `hasil_tes.length >= 1`
    - salah satu `hasil_kategori` terindikasi dengan nama mengandung `Inatensi`
  - Detail Salsa: `perlu_tindak_lanjut === false` dan `teks_level_1.rekomendasi === null`.
  - `GET /hasil/:id/ekspor`: content-type `application/pdf`, body diawali `%PDF`.
  - `POST /sesi/:id/hasil/ekspor {}`: content-type zip, body diawali `PK`.
  - `POST /sesi/ekspor { sesi_ids: [id] }`: zip.
  - `DELETE /sekolah/sesi/:id`: 409.
  - `POST /sekolah/sesi/:id/akhiri`: 200.
  - Orang tua `POST /public/skrining/sesi/validasi` dengan kode sesi itu: 400 dengan pesan `/sudah ditutup/`.
- [ ] **Step 2:** Jalankan spec 03 sampai 05. Hasil yang diharapkan: PASS. Berhenti untuk review.

### Task 6: Skenario monitoring Super Admin (`e2e/06-monitoring-super-admin.spec.js`)

Langkah:

- [ ] **Step 1:** Tulis spec dengan langkah-langkah berikut:
  - Cari id sekolah demo.
  - `GET /super-admin/sekolah/:id/sesi?search=E2E`: sesi `SESI_E2E` ada, dengan `jumlah_peserta === 2` dan `jumlah_selesai === 2`.
  - `GET /sesi/:sessionId`: `data.ringkasan.level_1.perlu_tindak_lanjut === 1`, `kelas_tersedia` memuat `5E2E`.
  - Detail siswa Raka (pakai `siswa.id` dari `items`):
    - `responden === undefined`
    - `kesimpulan === undefined`
    - setiap `hasil_kategori[].rekomendasi === undefined`
    - `teks_level_1.rekomendasi === undefined`
  - `POST /hasil/export { sessionIds: [id] }`: `text/csv`, tiga byte pertama BOM `EF BB BF`, baris pertama diawali `Sekolah,NPSN,Sesi`.
  - Ekspor yang sama dengan `format: "json"`: `data.total_baris === 2`.
  - `sessionIds: [id, 999999]`: 404 dengan pesan `/999999/`.
  - Cari sesi `ABC123` lewat `?search=ABC123`, lalu `POST /super-admin/sesi/:id/akhiri`: 200.
- [ ] **Step 2:** Jalankan `npm run test:e2e`. Hasil yang diharapkan: semua spec PASS, dan database di-reset lagi di akhir. Berhenti untuk review.

### Task 7: Laporan PDF

**Files:**
- Create: `scripts/laporan-e2e.js`
- Modify: `scripts/jalankan-e2e.js`
- Test: `tests/laporanE2e.test.js`, fixture `tests/fixtures/playwright-hasil.json`

**Interfaces:**
- Produces, di `scripts/laporan-e2e.js`:
  - `ringkasHasil(json): { skenario: Array<{ judul: string, file: string, status: "lulus"|"gagal"|"dilewati", durasi_ms: number, langkah: Array<{ judul: string, status: "lulus"|"gagal", durasi_ms: number, error?: string }> }>, total: { skenario, langkah, lulus, gagal, dilewati, durasi_ms } }`. Suite ditelusuri secara rekursif. Status sebuah test diambil dari `results.at(-1).status` (`passed`/`failed`/`timedOut`/`skipped`).
  - `susunDokumen(ringkasan, meta): object`, yaitu docDefinition pdfmake. Isinya mengikuti bagian "Isi PDF" di spec, bagian 1 sampai 7. `meta = { tanggal, commit, pesanCommit, branch, node, playwright, database, baseURL }`.
  - Bila dijalankan langsung (`node scripts/laporan-e2e.js`): baca `e2e-results/hasil.json`, kumpulkan `meta` dengan `git rev-parse --short HEAD`, `git log -1 --pretty=%s`, `git branch --show-current`, `process.version`, `json.config.version`, dan `config.db.name` dari `src/config`. Tulis PDF ke `docs/laporan-e2e.pdf`. Pakai cara pdfmake yang sama dengan `src/services/sekolah/sekolahEksporHasil.js`.

Langkah:

- [ ] **Step 1:** Buat fixture: dua file. Satu file berisi `describe` bersarang dengan satu test lulus (2 step). File lainnya berisi satu test gagal (1 step dengan `error.message: "expected 200, got 500"`) dan satu test `skipped`.
- [ ] **Step 2:** Tulis test yang gagal:
  - `ringkasHasil menghitung total dari suite bersarang`: `total = { skenario: 3, langkah: 3, lulus: 1, gagal: 1, dilewati: 1 }`.
  - `ringkasHasil menyimpan pesan error langkah gagal`.
  - `susunDokumen memuat commit, ringkasan, dan daftar kegagalan`: `JSON.stringify(doc)` memuat hash commit, `"expected 200, got 500"`, dan teks `"Daftar Kegagalan"`.
  - `susunDokumen menulis "Tidak ada kegagalan" bila semua lulus`.
- [ ] **Step 3:** Jalankan `npx tsx --test tests/laporanE2e.test.js`. Hasil yang diharapkan: FAIL.
- [ ] **Step 4:** Implementasikan `ringkasHasil` dan `susunDokumen`, plus bagian yang menulis file PDF.
- [ ] **Step 5:** Jalankan test. Hasil yang diharapkan: PASS.
- [ ] **Step 6:** Ubah `jalankan-e2e.js`. Setelah Playwright selesai, jalankan `spawnSync("node", ["scripts/laporan-e2e.js"], { stdio: "inherit" })`, lalu keluar dengan status **Playwright**. Kalau `hasil.json` tidak ada (Playwright gagal sebelum test berjalan), cetak peringatan dan lewati pembuatan PDF.
- [ ] **Step 7:** Jalankan `npm run test:e2e`. Hasil yang diharapkan: `docs/laporan-e2e.pdf` terbentuk. Buka file itu dan pastikan ketujuh bagian ada. Berhenti untuk review.

### Task 8: Bersih-bersih dan dokumentasi

**Files:**
- Delete: `scripts/test-e2e-live.js`
- Modify: `README.md` (baris `test:e2e` di tabel Script, plus bagian singkat "Pengujian E2E": perlu MySQL, `SEED_PASSWORD`, port 5000 kosong, database dev direset, PDF ditulis ke `docs/laporan-e2e.pdf`, jangan dijalankan bersamaan dengan `npm test`)
- Modify: `HANDOFF.md` (ganti rujukan ke script lama)

Langkah:

- [ ] **Step 1:** Hapus script lama. Cari sisa rujukannya dengan grep `test-e2e-live` di seluruh repo kecuali `node_modules`. Hasil yang diharapkan: 0.
- [ ] **Step 2:** Perbarui README dan HANDOFF.
- [ ] **Step 3:** Jalankan `npm test`, lalu `npm run test:e2e`. Hasil yang diharapkan: keduanya hijau dan PDF terbentuk. Berhenti untuk review akhir.

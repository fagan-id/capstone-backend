import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

const HASIL = "e2e-results/hasil.json";

// Hapus hasil run sebelumnya agar PDF tidak pernah disusun dari data lama.
rmSync(HASIL, { force: true });

const { status } = spawnSync("npx", ["playwright", "test"], { stdio: "inherit", shell: true });

let statusLaporan = 0;
if (existsSync(HASIL)) {
  statusLaporan = spawnSync("node", ["scripts/laporan-e2e.js"], { stdio: "inherit" }).status ?? 1;
} else {
  console.warn(`Peringatan: ${HASIL} tidak ada (Playwright gagal sebelum test berjalan). PDF tidak dibuat.`);
}

// Exit code mengikuti Playwright; bila test lulus tetapi PDF gagal dibuat, tetap gagal.
const statusPlaywright = status ?? 1;
process.exit(statusPlaywright !== 0 ? statusPlaywright : statusLaporan);

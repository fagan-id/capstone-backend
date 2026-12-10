import { execSync } from "node:child_process";

export default function teardown() {
  execSync("npx prisma migrate reset --force", { stdio: "inherit" });
  execSync("npm run db:seed", { stdio: "inherit" });
}

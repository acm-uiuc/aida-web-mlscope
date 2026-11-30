import { copyFile, cp, mkdir, rm } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
const publicDir = new URL("../public/", import.meta.url);
const archive = new URL("ml_scope/", publicDir);

await mkdir(publicDir, { recursive: true });
await rm(archive, { recursive: true, force: true });
await cp(new URL("ml_scope/", root), archive, { recursive: true });
const customDomain = new URL("CNAME", publicDir);
if (process.env.NEXT_PUBLIC_BASE_PATH) {
  await rm(customDomain, { force: true });
} else {
  await copyFile(new URL("CNAME", root), customDomain);
}

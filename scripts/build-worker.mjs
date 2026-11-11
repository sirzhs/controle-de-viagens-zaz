import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".ico": "image/x-icon",
};
const assets = {};
for (const file of await readdir("dist", { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const extension = file.name.slice(file.name.lastIndexOf("."));
  if (!(extension in mime)) throw new Error(`Tipo de arquivo sem suporte: ${file.name}`);
  const path = join(file.parentPath, file.name);
  const encoding = mime[extension].startsWith("image/") ? "base64" : "utf8";
  assets[`/${path.slice(5)}`] = { mime: mime[extension], content: await readFile(path, encoding) };
}
const temporaryAssets = "worker/assets.generated.json";
await writeFile(temporaryAssets, JSON.stringify(assets));
try {
  await mkdir("dist/server", { recursive: true });
  await build({
    entryPoints: ["worker/index.ts"],
    outfile: "dist/server/index.js",
    bundle: true,
    format: "esm",
    minify: true,
    platform: "browser",
  });
} finally {
  await rm(temporaryAssets);
}

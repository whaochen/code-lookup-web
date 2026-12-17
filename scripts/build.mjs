import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");

function shortHash(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 8);
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, "assets"), { recursive: true });
fs.mkdirSync(path.join(dist, "data"), { recursive: true });

// 編譯 TypeScript（優先使用本專案 node_modules，否則回退至 PATH / 父層）
execSync("npx --no-install tsc", { cwd: root, stdio: "inherit" });

// 複製 CSS 並計算內容 hash（防止 Cloudflare / 瀏覽器「新 HTML 配舊 CSS/JS」快取錯位）
const distCss = path.join(dist, "assets", "styles.css");
fs.copyFileSync(path.join(root, "src", "styles.css"), distCss);
const cssHash = shortHash(distCss);
const jsHash = shortHash(path.join(dist, "assets", "app.js"));

let html = fs.readFileSync(path.join(root, "index.html"), "utf-8");
html = html
  .replace("./assets/styles.css", `./assets/styles.css?v=${cssHash}`)
  .replace("./assets/app.js", `./assets/app.js?v=${jsHash}`);
fs.writeFileSync(path.join(dist, "index.html"), html, "utf-8");

const dataFiles = [
  "codes_master.json",
  "citations.json",
  "v2_changelog.json",
  "search_aliases.json",
  "equipment_material_links.json",
];
for (const file of dataFiles) {
  const srcFile = path.join(root, "src", "data", file);
  if (!fs.existsSync(srcFile)) {
    throw new Error(`缺少資料檔：${srcFile}（請先執行 npm run extract）`);
  }
  fs.copyFileSync(srcFile, path.join(dist, "data", file));
}

const publicDir = path.join(root, "public");
if (fs.existsSync(publicDir)) {
  for (const entry of fs.readdirSync(publicDir)) {
    fs.cpSync(path.join(publicDir, entry), path.join(dist, entry), { recursive: true });
  }
}

console.log(`Build succeeded -> ${dist}`);

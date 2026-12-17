import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, "assets"), { recursive: true });
fs.mkdirSync(path.join(dist, "data"), { recursive: true });

// 編譯 TypeScript（優先使用本專案 node_modules，否則回退至 PATH / 父層）
execSync("npx --no-install tsc", { cwd: root, stdio: "inherit" });

// 複製靜態資源
fs.copyFileSync(path.join(root, "index.html"), path.join(dist, "index.html"));
fs.copyFileSync(path.join(root, "src", "styles.css"), path.join(dist, "assets", "styles.css"));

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

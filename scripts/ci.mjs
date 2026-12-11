import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";

const ROOT = process.cwd();
const BUILD_DIR = path.join(os.tmpdir(), "laion-next-build");
const DIST_DIR = path.join(ROOT, "dist");

const COPY_ITEMS = [
  "src",
  "content",
  "blog",
  "blog-de",
  "notes",
  "public",
  "scripts",
  "next.config.js",
  "tailwind.config.js",
  "postcss.config.js",
  ".eslintrc.json",
  ".nojekyll",
];

function run(cmd, args, cwd = ROOT) {
  const res = spawnSync(cmd, args, { cwd, stdio: "inherit", env: process.env });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function prepareBuildDir() {
  if (fs.existsSync(path.join(BUILD_DIR, "node_modules"))) {
    return;
  }
  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
  fs.mkdirSync(BUILD_DIR, { recursive: true });
  for (const item of COPY_ITEMS) {
    const src = path.join(ROOT, item);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(BUILD_DIR, item), { recursive: true });
    }
  }
  fs.copyFileSync(
    path.join(ROOT, "ci", "next-package.json"),
    path.join(BUILD_DIR, "package.json")
  );
  fs.copyFileSync(
    path.join(ROOT, "ci", "next-package-lock.json"),
    path.join(BUILD_DIR, "package-lock.json")
  );
  run("npm", ["ci"], BUILD_DIR);
}

function verifyDonationSource() {
  const donationsJs = fs
    .readFileSync(path.join(ROOT, "src", "pages", "donations.js"), "utf8")
    .replace(/\s+/g, " ");
  const deWarning =
    "Leider wird unser Vereinskonto für einen Anlagebetrug missbräuchlich verwendet.";
  if (!donationsJs.includes(deWarning)) {
    throw new Error("German fraud warning missing in src/pages/donations.js");
  }
  if (!donationsJs.includes("investment fraud scheme")) {
    throw new Error("English fraud warning missing in src/pages/donations.js");
  }
}

function verifyDonationDataFile() {
  const raw = fs.readFileSync(
    path.join(ROOT, "public", "donations-data.json"),
    "utf8"
  );
  const parsed = JSON.parse(raw);
  if (parsed.v !== 1 || typeof parsed.payload !== "string" || !parsed.payload) {
    throw new Error("Invalid public/donations-data.json format");
  }
}

function verifyBuildOutput(outDir) {
  const donationsHtml = fs.readFileSync(
    path.join(outDir, "donations", "index.html"),
    "utf8"
  );
  const donationsNormalized = donationsHtml.replace(/\s+/g, " ");
  if (
    !donationsNormalized.includes("Leider wird unser Vereinskonto") ||
    !donationsNormalized.includes("investment fraud scheme")
  ) {
    throw new Error("Fraud warnings missing in out/donations/index.html");
  }
  const forbidden = [
    "DE96430609671260733601",
    "GENODEM1GLS",
    "GLS Gemeinschaftsbank",
    "laion-gls-donation-account",
  ];
  for (const needle of forbidden) {
    if (donationsHtml.toLowerCase().includes(needle.toLowerCase())) {
      throw new Error(`Bank detail '${needle}' leaked in out/donations/index.html`);
    }
  }
  const payloadFile = fs.readFileSync(
    path.join(outDir, "donations-data.json"),
    "utf8"
  );
  for (const needle of forbidden) {
    if (payloadFile.toLowerCase().includes(needle.toLowerCase())) {
      throw new Error(`Bank detail '${needle}' unmasked in out/donations-data.json`);
    }
  }
  const homeHtml = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
  if (!homeHtml.includes("TRULY OPEN AI")) {
    throw new Error("Restored Next.js homepage marker missing in out/index.html");
  }
}

const cmd = process.argv[2];

if (cmd === "lint") {
  prepareBuildDir();
  run("npm", ["run", "lint"], BUILD_DIR);
} else if (cmd === "format-check") {
  verifyDonationDataFile();
} else if (cmd === "check") {
  verifyDonationSource();
} else if (cmd === "build") {
  prepareBuildDir();
  run("node", ["scripts/generate-donation-payload.js"], BUILD_DIR);
  run("npm", ["run", "deploy"], BUILD_DIR);
  const outDir = path.join(BUILD_DIR, "out");
  verifyBuildOutput(outDir);
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.cpSync(outDir, DIST_DIR, { recursive: true });
  console.log("Built Next.js static export and verified anti-spam output -> ./dist");
} else if (cmd === "dev") {
  prepareBuildDir();
  run("npm", ["run", "dev"], BUILD_DIR);
} else {
  console.error(`Unknown ci command: ${cmd}`);
  process.exit(1);
}

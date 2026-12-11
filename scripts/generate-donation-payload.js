const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const MASK_KEY = "laion-bank-guard-v1";

function xorEncode(text, key) {
  const input = Buffer.from(text, "utf8");
  const keyBytes = Buffer.from(key, "utf8");
  const out = Buffer.allocUnsafe(input.length);
  for (let i = 0; i < input.length; i += 1) {
    out[i] = input[i] ^ keyBytes[i % keyBytes.length];
  }
  return out.toString("base64");
}

function main() {
  const mdPath = path.join(process.cwd(), "content", "donations.md");
  const outPath = path.join(process.cwd(), "public", "donations-data.json");
  const { data } = matter(fs.readFileSync(mdPath, "utf8"));

  const payload = {
    name: data.name || "",
    iban: data.iban || "",
    bic: data.bic || "",
    bank: data.bank || "",
    qrImage: data.qrImage || "",
  };

  const wrapped = {
    v: 1,
    payload: xorEncode(JSON.stringify(payload), MASK_KEY),
  };

  fs.writeFileSync(outPath, `${JSON.stringify(wrapped)}\n`, "utf8");
}

main();

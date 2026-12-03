/**
 * Generates the PWA and app icons from the logo's icon variant (src/app/icon.svg's mark).
 * Run: npx tsx scripts/make-icons.ts. Outputs are committed.
 */
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const GREEN = "#0B6B45";
// The mark drawn on a 120×120 grid (same paths as src/app/icon.svg).
const MARK = `
  <circle cx="60" cy="60" r="38" fill="none" stroke="#FFFFFF" stroke-width="14"/>
  <path d="M26 82 L50 60 L64 72 L100 34 M84 32 L102 32 L102 50" fill="none" stroke="${GREEN}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M26 82 L50 60 L64 72 L100 34 M84 32 L102 32 L102 50" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;

/** rounded: the app tile with transparent corners; full bleed + scale: for maskable / iOS (the OS adds its own mask). */
const svg = ({ rounded, scale }: { rounded: boolean; scale: number }) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <rect width="120" height="120" ${rounded ? 'rx="28"' : ""} fill="${GREEN}"/>
  <g transform="translate(60 60) scale(${scale}) translate(-60 -60)">${MARK}</g>
</svg>`);

const png = (source: Buffer, size: number) => sharp(source, { density: 600 }).resize(size, size).png().toBuffer();

async function main() {
  const tile = svg({ rounded: true, scale: 1 });
  const bleed = svg({ rounded: false, scale: 0.86 }); // iOS rounds corners itself and shows black behind transparency
  const maskable = svg({ rounded: false, scale: 0.68 }); // keeps the mark inside the 80% maskable safe zone
  writeFileSync("public/icons/icon-192.png", await png(tile, 192));
  writeFileSync("public/icons/icon-512.png", await png(tile, 512));
  writeFileSync("public/icons/icon-maskable-512.png", await png(maskable, 512));
  writeFileSync("src/app/apple-icon.png", await sharp(await png(bleed, 180)).flatten({ background: GREEN }).png().toBuffer()); // iOS wants no alpha

  // favicon.ico holding one 32×32 PNG (ICO allows PNG entries).
  const ico32 = await png(tile, 32);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(32, 6);
  header.writeUInt8(32, 7);
  header.writeUInt16LE(1, 10); // colour planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(ico32.length, 14);
  header.writeUInt32LE(22, 18); // image offset
  writeFileSync("src/app/favicon.ico", Buffer.concat([header, ico32]));
  console.log("icons written");
}

void main();

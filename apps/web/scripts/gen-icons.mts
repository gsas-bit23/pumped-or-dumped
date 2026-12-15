// Regenerates the static brand icons from src/lib/brand.ts.  Run: node apps/web/scripts/gen-icons.mts
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { podMarkSvg } from "../src/lib/brand.ts";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: Math.ceil((72 * size) / 64) * 2 }).resize(size, size).png().toBuffer();

// favicon: SVG (simple plain-bowl P so it stays crisp at 16–32px) + ICO fallback with 16/32 simple and 48 full PNGs
const fav = podMarkSvg({ id: "pf", detail: "simple" });
writeFileSync(join(web, "src/app/icon.svg"), fav + "\n");
const icoSizes = [16, 32, 48];
const pngs = await Promise.all(icoSizes.map((s) => png(s === 48 ? podMarkSvg({ id: "pf" }) : fav, s)));
const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
let off = head.length;
pngs.forEach((b, i) => {
  const e = 6 + 16 * i, s = icoSizes[i];
  head.writeUInt8(s, e); head.writeUInt8(s, e + 1); head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(b.length, e + 8); head.writeUInt32LE(off, e + 12);
  off += b.length;
});
writeFileSync(join(web, "src/app/favicon.ico"), Buffer.concat([head, ...pngs]));

// apple touch icon: full-bleed cobalt (iOS rounds the corners itself)
writeFileSync(join(web, "src/app/apple-icon.png"), await png(podMarkSvg({ id: "pa", bg: "square", scale: 1 }), 180));
// web manifest icons (+ maskable with a safe zone)
writeFileSync(join(web, "public/icon-192.png"), await png(podMarkSvg({ id: "p1" }), 192));
writeFileSync(join(web, "public/icon-512.png"), await png(podMarkSvg({ id: "p2" }), 512));
writeFileSync(join(web, "public/icon-maskable-512.png"), await png(podMarkSvg({ id: "p3", bg: "square", scale: 0.8 }), 512));
console.log("icons written");

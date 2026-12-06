// Draw the Cutest Puppy — a golden puppy drawn entirely with code.
// Pure Node: our own pixel rasteriser (ellipses, lines, hearts, fur strokes)
// plus a hand-rolled PNG encoder on top of node:zlib. No assets, no network.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
type RGB = [number, number, number];
const buf = new Uint8Array(W * H * 3);

const GOLD: RGB = [247, 196, 107];
const GOLD_DEEP: RGB = [217, 142, 50];
const GOLD_DARK: RGB = [185, 111, 36];
const CREAM: RGB = [255, 232, 194];
const MUZZLE: RGB = [255, 240, 214];
const BROWN: RGB = [43, 26, 18];
const PINK: RGB = [255, 143, 163];
const BLUSH: RGB = [255, 159, 176];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function paint(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 3;
  const t = clamp(a, 0, 1);
  buf[i] = Math.round(buf[i] * (1 - t) + c[0] * t);
  buf[i + 1] = Math.round(buf[i + 1] * (1 - t) + c[1] * t);
  buf[i + 2] = Math.round(buf[i + 2] * (1 - t) + c[2] * t);
}

// Filled ellipse with a soft anti-aliased edge (rot in radians).
function ellipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: RGB, a = 1, soft = 0.018): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const R = Math.max(rx, ry) + 3;
  const x0 = Math.max(0, Math.floor(cx - R));
  const x1 = Math.min(W - 1, Math.ceil(cx + R));
  const y0 = Math.max(0, Math.floor(cy - R));
  const y1 = Math.min(H - 1, Math.ceil(cy + R));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const d = Math.sqrt((lx / rx) * (lx / rx) + (ly / ry) * (ly / ry));
      const cov = clamp((1 - d) / soft + 0.5, 0, 1);
      if (cov > 0) paint(x, y, c, a * cov);
    }
  }
}
function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, 0, c, a);
}
function line(x1: number, y1: number, x2: number, y2: number, wdt: number, c: RGB, a = 1): void {
  const r = wdt / 2;
  const x0 = Math.max(0, Math.floor(Math.min(x1, x2) - r - 2));
  const x1b = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + r + 2));
  const y0 = Math.max(0, Math.floor(Math.min(y1, y2) - r - 2));
  const y1b = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + r + 2));
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy || 1;
  for (let y = y0; y <= y1b; y++) {
    for (let x = x0; x <= x1b; x++) {
      let t = ((x - x1) * vx + (y - y1) * vy) / len2;
      t = clamp(t, 0, 1);
      const px = x1 + vx * t;
      const py = y1 + vy * t;
      const d = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
      const cov = clamp(r + 0.8 - d, 0, 1);
      if (cov > 0) paint(x, y, c, a * cov);
    }
  }
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, wdt: number, c: RGB, a = 1): void {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * r));
  let px = cx + r * Math.cos(a0);
  let py = cy + r * Math.sin(a0);
  for (let i = 1; i <= steps; i++) {
    const t = a0 + ((a1 - a0) * i) / steps;
    const nx = cx + r * Math.cos(t);
    const ny = cy + r * Math.sin(t);
    line(px, py, nx, ny, wdt, c, a);
    px = nx;
    py = ny;
  }
}
function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  circle(cx - s * 0.42, cy - s * 0.18, s * 0.52, c, a);
  circle(cx + s * 0.42, cy - s * 0.18, s * 0.52, c, a);
  // lower point: a small rotated square (diamond) under the two lobes
  const x0 = Math.floor(cx - s);
  const x1 = Math.ceil(cx + s);
  const y0 = Math.floor(cy - s * 0.2);
  const y1 = Math.ceil(cy + s * 1.15);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = (y - (cy - s * 0.2)) / (s * 1.35);
      if (t < 0 || t > 1) continue;
      const half = s * 0.92 * (1 - t) + 1;
      if (Math.abs(x - cx) <= half) paint(x, y, c, a * 0.98);
    }
  }
}

// Deterministic RNG so every run draws the identical puppy.
let seed = 20261206;
function rnd(): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}

// ---------- background: warm sky melting into a grassy hill ----------
const SKY_TOP: RGB = [255, 246, 220];
const SKY_MID: RGB = [255, 221, 232];
const SKY_LOW: RGB = [214, 246, 224];
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const t = y / H;
    let c = t < 0.55 ? mix(SKY_TOP, SKY_MID, t / 0.55) : mix(SKY_MID, SKY_LOW, (t - 0.55) / 0.45);
    const hill = 742 + 26 * Math.sin(x / 170) + 14 * Math.sin(x / 61 + 2);
    if (y > hill) {
      const g = clamp((y - hill) / 260, 0, 1);
      c = mix([150, 219, 124], [74, 166, 84], g);
    }
    const i = (y * W + x) * 3;
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
  }
}
// soft sun + clouds
circle(902, 108, 62, [255, 224, 130], 0.85);
circle(902, 108, 88, [255, 232, 160], 0.28);
for (const [cx, cy, s] of [[150, 120, 1], [330, 74, 0.7], [760, 190, 0.8], [90, 300, 0.6]] as const) {
  ellipse(cx, cy, 86 * s, 34 * s, 0, [255, 255, 255], 0.75);
  ellipse(cx + 44 * s, cy + 8 * s, 60 * s, 26 * s, 0, [255, 255, 255], 0.7);
  ellipse(cx - 48 * s, cy + 10 * s, 54 * s, 22 * s, 0, [255, 255, 255], 0.7);
}

// ---------- puppy (shadow, tail, body) ----------
ellipse(512, 918, 305, 46, 0, [46, 120, 60], 0.22);
ellipse(764, 792, 122, 40, -0.55, GOLD_DEEP, 1); // wagging tail
ellipse(852, 742, 44, 34, -0.55, CREAM, 1); // tail tip
ellipse(512, 788, 218, 152, 0, GOLD, 1); // body
ellipse(512, 822, 132, 106, 0, CREAM, 1); // belly
// ground paws
ellipse(348, 906, 82, 42, 0, GOLD, 1);
ellipse(348, 900, 62, 32, 0, CREAM, 1);
ellipse(648, 908, 82, 42, 0, GOLD, 1);
ellipse(648, 902, 62, 32, 0, CREAM, 1);
for (const px of [322, 352, 382]) line(px, 884, px, 906, 5, GOLD_DARK, 0.55);
for (const px of [622, 652, 682]) line(px, 886, px, 908, 5, GOLD_DARK, 0.55);
// raised waving paw (right side): arm up, paw open at the top, clear of the ear
ellipse(768, 672, 50, 112, -0.62, GOLD, 1);
circle(852, 596, 58, GOLD, 1);
circle(852, 596, 42, CREAM, 0.55);
ellipse(852, 608, 26, 20, 0, PINK, 0.95); // main pad
circle(820, 564, 11, PINK, 0.95);
circle(846, 550, 11, PINK, 0.95);
circle(874, 552, 11, PINK, 0.95);
circle(896, 570, 10, PINK, 0.95);

// collar (sits under the head, heart tag added after the head)
ellipse(512, 650, 188, 54, 0, [232, 74, 95], 1);

// ---------- ears, behind the head ----------
ellipse(282, 402, 90, 178, 0.48, GOLD_DEEP, 1);
ellipse(296, 424, 48, 112, 0.48, GOLD_DARK, 0.55);
ellipse(740, 378, 90, 178, -0.46, GOLD_DEEP, 1);
ellipse(726, 400, 48, 112, -0.46, GOLD_DARK, 0.55);

// ---------- head, tilted a curious few degrees ----------
const HCX = 512;
const HCY = 428;
const TILT = -0.11;
const TC = Math.cos(TILT);
const TS = Math.sin(TILT);
function hp(lx: number, ly: number): [number, number] {
  return [HCX + lx * TC - ly * TS, HCY + lx * TS + ly * TC];
}
ellipse(HCX, HCY, 268, 242, TILT, GOLD, 1);
// forehead tuft
for (const [lx, ly, r] of [[-58, -228, 44], [0, -244, 50], [58, -228, 44]] as const) {
  const [x, y] = hp(lx, ly);
  circle(x, y, r, GOLD, 1);
}
// gentle fur strokes clipped to head and body
for (let i = 0; i < 900; i++) {
  const onHead = i < 560;
  const ang = rnd() * Math.PI * 2;
  const rr = Math.sqrt(rnd());
  const cx = onHead ? HCX + Math.cos(ang) * rr * 238 : 512 + Math.cos(ang) * rr * 190;
  const cy = onHead ? HCY + Math.sin(ang) * rr * 212 : 788 + Math.sin(ang) * rr * 128;
  const ln = 6 + rnd() * 10;
  const shade = rnd() > 0.5 ? GOLD_DEEP : ([255, 222, 160] as RGB);
  line(cx, cy, cx + ln * 0.4, cy + ln, 3, shade, 0.1 + rnd() * 0.08);
}
// rosy blush cheeks
{
  const [x1, y1] = hp(-178, 82);
  const [x2, y2] = hp(178, 82);
  ellipse(x1, y1, 52, 26, TILT, BLUSH, 0.55);
  ellipse(x2, y2, 52, 26, TILT, BLUSH, 0.55);
}
// raised eyebrows (soft arcs, curious look)
for (const sgn of [-1, 1]) {
  const [bx, by] = hp(sgn * 108, -108);
  arc(bx, by, 52, Math.PI * 1.12, Math.PI * 1.88, 11, GOLD_DARK, 0.5);
}
// huge shiny eyes
for (const sgn of [-1, 1]) {
  const [ex, ey] = hp(sgn * 108, -28);
  circle(ex, ey, 47, [90, 52, 24], 1); // iris rim
  circle(ex, ey, 39, BROWN, 1); // pupil
  circle(ex - 13, ey - 15, 14, [255, 255, 255], 1); // big sparkle
  circle(ex + 13, ey + 11, 7, [255, 255, 255], 0.95); // small sparkle
  // lashes
  for (let k = -1; k <= 1; k++) {
    const a = -Math.PI / 2 + sgn * 0.55 + k * 0.3;
    line(ex + 44 * Math.cos(a), ey + 44 * Math.sin(a), ex + 58 * Math.cos(a), ey + 58 * Math.sin(a), 6, BROWN, 0.9);
  }
}
// muzzle, nose, mouth and tongue
{
  const [mx, my] = hp(0, 104);
  ellipse(mx, my, 148, 100, TILT, MUZZLE, 1);
  const [nx, ny] = hp(0, 58);
  ellipse(nx, ny, 54, 35, TILT, [58, 36, 26], 1);
  ellipse(nx - 17, ny - 11, 19, 9, TILT, [255, 255, 255], 0.75);
  // mouth: two happy little curves under the nose
  const [cxm, cym] = hp(0, 96);
  arc(cxm - 34, cym, 36, 0.15 * Math.PI, 0.85 * Math.PI, 7, BROWN, 0.9);
  arc(cxm + 34, cym, 36, 0.15 * Math.PI, 0.85 * Math.PI, 7, BROWN, 0.9);
  line(cxm, cym - 4, cxm, cym + 16, 7, BROWN, 0.9);
  // tiny tongue poking out, slightly to one side
  const [tx, ty] = hp(30, 168);
  ellipse(tx, ty, 37, 54, TILT + 0.08, PINK, 1);
  ellipse(tx, ty, 37, 54, TILT + 0.08, [232, 110, 135], 0.0);
  line(tx, ty - 30, tx, ty + 34, 5, [214, 96, 120], 0.7);
  ellipse(tx - 8, ty + 6, 12, 24, TILT, [255, 178, 193], 0.8);
  // freckles on the muzzle
  for (const [fx, fy] of [[-86, 92], [-64, 108], [86, 92], [64, 108]] as const) {
    const [x, y] = hp(fx, fy);
    circle(x, y, 5, GOLD_DARK, 0.5);
  }
}
// collar heart tag, front and centre
heart(512, 700, 34, [255, 196, 64], 1);
circle(512, 684, 6, [146, 96, 20], 1);

// ---------- foreground: grass blades, daisies, floating hearts ----------
for (let i = 0; i < 210; i++) {
  const x = rnd() * W;
  const y = 888 + rnd() * 122;
  const hgt = 14 + rnd() * 24;
  line(x, y, x + (rnd() - 0.5) * 14, y - hgt, 4, rnd() > 0.5 ? [62, 148, 72] : [96, 184, 92], 0.8);
}
function daisy(cx: number, cy: number, s: number, petal: RGB): void {
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ellipse(cx + Math.cos(a) * s, cy + Math.sin(a) * s, s * 0.62, s * 0.4, a, petal, 0.95);
  }
  circle(cx, cy, s * 0.5, [255, 200, 64], 1);
}
daisy(120, 872, 22, [255, 255, 255]);
daisy(196, 946, 17, [255, 214, 232]);
daisy(908, 884, 22, [255, 255, 255]);
daisy(842, 958, 16, [255, 214, 232]);
daisy(66, 972, 15, [255, 255, 255]);
daisy(962, 972, 15, [255, 236, 170]);
heart(168, 196, 24, PINK, 0.8);
heart(872, 300, 19, PINK, 0.7);
heart(812, 128, 14, [255, 178, 193], 0.8);
// sparkles
for (const [sx, sy, s] of [[238, 268, 13], [792, 226, 11], [880, 470, 10]] as const) {
  line(sx - s, sy, sx + s, sy, 5, [255, 255, 255], 0.9);
  line(sx, sy - s, sx, sy + s, 5, [255, 255, 255], 0.9);
}

// ---------- PNG encoder (CRC32 + zlib) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0; // filter: none
  Buffer.from(buf.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type: truecolour RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "./output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} ${png.length} bytes ${W}x${H}`);

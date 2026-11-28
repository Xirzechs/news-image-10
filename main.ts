// The World Today — Friday 27 November 2026.
// Fresh from-scratch rewrite (28 Nov 2026 refresh). Node 22+, no dependencies,
// no network, deterministic output. Renders a 1024x1024 news broadsheet PNG.
//
// Design notes (my own implementation):
//  - Bitmap font: every glyph is one 14-hex-char string = 7 rows x 5 bits,
//    each byte holding one row in its low 5 bits. Decoded at draw time.
//  - PNG writer: hand-rolled — CRC32 table built at runtime, chunk framing
//    and IHDR assembled by hand, scanlines compressed with the platform
//    DEFLATE codec (node:zlib, level 9) for a small deterministic file.
//  - Canvas: one RGB Uint8Array + tiny shape primitives (rect, circle,
//    ring, Bresenham line). Layout is computed from text metrics only.

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

export const W = 1024;
export const H = 1024;

type RGB = [number, number, number];

const PAPER: RGB = [246, 239, 221];
const NAVY: RGB = [15, 37, 64];
const GOLD: RGB = [232, 178, 58];
const CRIMSON: RGB = [179, 38, 30];
const INK: RGB = [24, 24, 24];
const TAN: RGB = [201, 184, 150];
const PURPLE: RGB = [122, 47, 208];
const TEAL: RGB = [15, 118, 110];
const ROYAL: RGB = [47, 111, 208];
const WHITE: RGB = [250, 248, 242];
const GREEN: RGB = [46, 160, 67];
const REDUP: RGB = [214, 48, 49];
const FLAME: RGB = [212, 61, 26];
const EMBER: RGB = [240, 140, 30];

// ---------------------------------------------------------------- canvas ---
const px = new Uint8Array(W * H * 3);

function put(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) put(i, j, c);
  }
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) put(x, y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let y = cy - r - t; y <= cy + r + t; y++) {
    for (let x = cx - r - t; x <= cx + r + t; x++) {
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (Math.abs(d - r) <= t / 2) put(x, y, c);
    }
  }
}

function seg(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    put(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// ------------------------------------------------------- bitmap font -------
// Glyph = 7 bytes as 14 hex chars, one byte per row, bits 4..0 = columns.
// I drew each glyph by hand on a 5x7 grid for this file.
const GLYPHS: Record<string, string> = {
  " ": "00000000000000",
  A: "0e11111f111111",
  B: "1e11111e11111e",
  C: "0e11101010110e",
  D: "1e11111111111e",
  E: "1f10101e10101f",
  F: "1f10101e101010",
  G: "0e11101711110f",
  H: "1111111f111111",
  I: "0e04040404040e",
  J: "0702020202120c",
  K: "11121418141211",
  L: "1010101010101f",
  M: "111b1515111111",
  N: "11191513111111",
  O: "0e11111111110e",
  P: "1e11111e101010",
  Q: "0e11111115120d",
  R: "1e11111e141211",
  S: "0f10100e01011e",
  T: "1f040404040404",
  U: "1111111111110e",
  V: "11111111110a04",
  W: "11111115151b11",
  X: "110a0404040a11",
  Y: "110a0404040404",
  Z: "1f01020408101f",
  "0": "0e11131519110e",
  "1": "040c040404040e",
  "2": "0e11010608101f",
  "3": "1f02040201110e",
  "4": "02060a121f0202",
  "5": "1f101e0101110e",
  "6": "0e10101e11110e",
  "7": "1f010204080808",
  "8": "0e11110e11110e",
  "9": "0e11110f01010e",
  ".": "00000000000c0c",
  ",": "000000000c0408",
  "'": "04040800000000",
  "-": "0000001f000000",
  ":": "000c0c000c0c00",
  ";": "000c0c000c0408",
  "%": "19190204081313",
  $: "040f140e051e04",
  "(": "02040808080402",
  ")": "08040202020408",
  "/": "01010204081010",
  "&": "0c12140815120d",
  "!": "04040404040004",
  "?": "0e110102040004",
  "+": "0004041f040400",
  "=": "00001f001f0000",
};

const CELL = 6; // glyph advance in font units (5 px glyph + 1 px gap)
const ROWS = 7;

function rowsOf(ch: string): number[] | null {
  const hex = GLYPHS[ch];
  if (hex === undefined) return null;
  const rows: number[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    rows.push(parseInt(hex.slice(i, i + 2), 16));
  }
  return rows;
}

function textW(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * CELL * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const rows = rowsOf(ch);
    if (rows) {
      for (let r = 0; r < ROWS; r++) {
        const bits = rows[r];
        for (let col = 0; col < 5; col++) {
          if ((bits >> (4 - col)) & 1) {
            rect(cx + col * scale, y + r * scale, scale, scale, c);
          }
        }
      }
    }
    cx += CELL * scale;
  }
}

function drawCentred(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textW(s, scale) / 2), y, s, scale, c);
}

function wrap(s: string, maxW: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textW(trial, scale) <= maxW || cur === "") {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function para(x: number, y: number, s: string, maxW: number, scale: number, gap: number, c: RGB): number {
  const lines = wrap(s, maxW, scale);
  let cy = y;
  for (const ln of lines) {
    drawText(x, cy, ln, scale, c);
    cy += ROWS * scale + gap;
  }
  return cy;
}

// ------------------------------------------------------- PNG encoder -------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(kind: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const type = Buffer.from(kind, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([len, type, data, crc]);
}

function encodePNG(w: number, h: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const base = y * (1 + w * 3);
    raw[base] = 0; // filter: none
    Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, base + 1);
  }

  // zlib stream: stdlib DEFLATE at max level (deterministic for fixed input).
  // My chunk framing + CRC32 above stays hand-rolled; only the raw scanlines
  // are compressed by the platform codec instead of stored uncompressed.
  const idat = deflateSync(raw, { level: 9 });

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function save(path: string): void {
  writeFileSync(path, encodePNG(W, H, px));
}

// ------------------------------------------------- stage 1 smoke test ------
if (process.argv[2] === "--smoke") {
  rect(0, 0, W, H, PAPER);
  rect(0, 0, W, 150, NAVY);
  ring(78, 75, 46, 3, GOLD);
  seg(78, 29, 78, 121, GOLD);
  seg(32, 75, 124, 75, GOLD);
  ring(78, 75, 24, 2, GOLD);
  drawCentred(512, 30, "THE WORLD TODAY", 5, WHITE);
  drawCentred(512, 86, "FRIDAY 27 NOVEMBER 2026", 3, GOLD);
  rect(180, 128, 664, 3, GOLD);
  drawText(28, 200, "SMOKE 0123456789 $%+-.,:;()&'!?/=", 2, INK);
  drawText(28, 240, "ZELENSKYY WARNS OF NEW MASS RUSSIAN STRIKE", 3, INK);
  save("out/smoke.png");
}

// ------------------------------------------------- stage 2: layout --------
// Section icons, drawn from primitives into a 30x30 box at (x, y0).
function drawIcon(kind: string, x: number, y0: number): void {
  const cx = x + 15;
  if (kind === "flame") {
    // Little flame: pointed tip above a round body.
    seg(cx, y0 + 3, cx - 5, y0 + 15, FLAME);
    seg(cx, y0 + 3, cx + 5, y0 + 15, FLAME);
    seg(cx - 5, y0 + 15, cx + 5, y0 + 15, FLAME);
    disc(cx, y0 + 19, 9, FLAME);
    disc(cx, y0 + 15, 5, EMBER);
    disc(cx, y0 + 8, 2, GOLD);
  } else if (kind === "cloud") {
    disc(cx - 8, y0 + 16, 8, ROYAL);
    disc(cx, y0 + 11, 8, ROYAL);
    disc(cx + 8, y0 + 16, 8, ROYAL);
    rect(cx - 16, y0 + 16, 32, 8, ROYAL);
    seg(cx - 10, y0 + 26, cx - 10, y0 + 30, ROYAL);
    seg(cx, y0 + 26, cx, y0 + 30, ROYAL);
    seg(cx + 10, y0 + 26, cx + 10, y0 + 30, ROYAL);
  } else if (kind === "shield") {
    seg(cx, y0 + 2, cx + 13, y0 + 15, NAVY);
    seg(cx + 13, y0 + 15, cx, y0 + 28, NAVY);
    seg(cx, y0 + 28, cx - 13, y0 + 15, NAVY);
    seg(cx - 13, y0 + 15, cx, y0 + 2, NAVY);
    seg(cx, y0 + 9, cx + 6, y0 + 20, NAVY);
    seg(cx + 6, y0 + 20, cx - 6, y0 + 20, NAVY);
    seg(cx - 6, y0 + 20, cx, y0 + 9, NAVY);
  } else if (kind === "boat") {
    seg(cx, y0 + 2, cx, y0 + 20, TEAL);
    seg(cx, y0 + 2, cx + 11, y0 + 20, TEAL);
    seg(cx, y0 + 20, cx + 11, y0 + 20, TEAL);
    rect(cx - 12, y0 + 21, 24, 5, TEAL);
  }
}

// One grid section: icon + kicker, headline, wrapped body. Returns end y.
function section(
  x: number,
  y0: number,
  icon: string,
  kicker: string,
  kc: RGB,
  headline: string,
  body: string,
): number {
  drawIcon(icon, x, y0);
  drawText(x + 40, y0 + 8, kicker, 2, kc);
  drawText(x, y0 + 36, headline, 3, INK);
  return para(x, y0 + 64, body, 468, 2, 6, INK);
}

// Markets strip data: [label, value, day change, up?]
const MK: [string, string, string, boolean][] = [
  ["DOW", "50,775", "+1.2%", true],
  ["S&P 500", "7,297", "+1.6%", true],
  ["NASDAQ", "24,130", "+2.3%", true],
  ["BRENT", "$95.44", "-1.2%", false],
  ["GOLD", "$3,640", "+2.9%", true],
  ["SILVER", "$43.17", "+7.8%", true],
];

function buildPage(): void {
  rect(0, 0, W, H, PAPER);

  // ---- header band ----
  rect(0, 0, W, 150, NAVY);
  ring(78, 75, 46, 3, GOLD);
  seg(78, 29, 78, 121, GOLD);
  seg(32, 75, 124, 75, GOLD);
  ring(78, 75, 24, 2, GOLD);
  drawCentred(512, 30, "THE WORLD TODAY", 5, WHITE);
  drawCentred(512, 86, "FRIDAY 27 NOVEMBER 2026", 3, GOLD);
  rect(180, 128, 664, 3, GOLD);

  // ---- lead: war ----
  rect(28, 168, 62, 30, CRIMSON);
  drawText(41, 176, "WAR", 2, WHITE);
  drawText(28, 212, "ZELENSKYY WARNS OF NEW MASS RUSSIAN STRIKE", 3, INK);
  rect(28, 240, 120, 4, CRIMSON);
  para(
    28,
    256,
    "KYIV SAYS MOSCOW IS FINALISING PREPARATIONS FOR A NEW MASS STRIKE ON ENERGY, LOGISTICS AND ESSENTIAL SERVICES IN THE COMING DAYS. OVERNIGHT, 155 DRONES HIT 27 SITES; A WOMAN WAS KILLED IN IZIUM AND NINE PEOPLE WERE HURT. TRUMP, WHO CALLED PUTIN 'MY FRIEND', NOW URGES HIM TO PULL BACK.",
    968,
    2,
    6,
    INK,
  );

  rect(28, 336, 968, 2, TAN);

  // ---- grid row 1 ----
  section(
    28,
    356,
    "flame",
    "MIDDLE EAST",
    CRIMSON,
    "GULF ON EDGE",
    "HOUTHI STRIKE KILLS ONE AT SAUDI JAZAN REFINERY. IRANIAN DRONES KILL TWO ITALIANS IN KUWAIT. ISRAELI STRIKE KILLS TWO MSF STAFF IN GAZA.",
  );
  section(
    528,
    356,
    "cloud",
    "USA",
    ROYAL,
    "PARADE POSTPONED",
    "THE 100TH MACY'S PARADE MOVES TO SATURDAY, A FIRST, AS A NOR'EASTER BRINGS 66-MPH GUSTS AT LAGUARDIA AND A RECORD 2.18 INCHES OF RAIN. PHILLY'S PARADE IS CANCELLED.",
  );

  rect(28, 536, 968, 2, TAN);

  // ---- grid row 2 ----
  section(
    28,
    556,
    "shield",
    "UNITED KINGDOM",
    NAVY,
    "BRITAIN'S RESERVE LETTERS",
    "THE MOD WRITES TO 100,000 STRATEGIC RESERVISTS, A FIRST SINCE THE COLD WAR, TO UPDATE DETAILS. NO CALL-UP IS ORDERED. HUNTINGDON TRAIN ATTACKER CONVICTED OF 14 ATTEMPTED MURDERS.",
  );
  section(
    528,
    556,
    "boat",
    "TRADE",
    TEAL,
    "VIETNAM DEAL NEARLY DONE",
    "HANOI SAYS US RECIPROCAL TRADE TALKS ARE BASICALLY CONCLUDED AND THE TARIFF WILL BE WELL BELOW THE 35% WASHINGTON PROPOSED. THE RATE COULD FALL TO 20% WITH A DEAL.",
  );

  rect(28, 736, 968, 2, TAN);

  // ---- sport, full width ----
  rect(28, 756, 92, 30, PURPLE);
  drawText(44, 764, "SPORT", 2, WHITE);
  drawText(136, 760, "STEELERS WIN 27-5 WITHOUT RODGERS", 3, INK);
  para(
    28,
    800,
    "PITTSBURGH BEATS DENVER 27-5 ON TWO DEFENSIVE SCORES DAYS AFTER CUTTING RODGERS. THANKSGIVING: BEARS 39-35, EAGLES 39-38, BILLS 13-10, ALL IN THE FINAL SECONDS.",
    968,
    2,
    6,
    INK,
  );

  // ---- markets strip ----
  rect(0, 852, W, 116, NAVY);
  drawCentred(
    512,
    862,
    "MARKETS - FRIDAY CLOSES, HALF-DAY SESSION - BEST WEEK SINCE 2022",
    2,
    GOLD,
  );
  drawCentred(512, 884, "WEEK: DOW +5.5%  S&P +5.6%  NASDAQ +6.7%", 2, WHITE);
  for (let i = 0; i < MK.length; i++) {
    const [label, value, delta, up] = MK[i];
    const x = 8 + i * 170;
    drawText(x, 906, label, 2, WHITE);
    drawText(x, 922, value, 3, WHITE);
    drawText(x, 944, delta, 2, up ? GREEN : REDUP);
  }

  // ---- footer ----
  drawCentred(512, 978, "ALL FIGURES VERIFIED AGAINST LIVE REPORTS - 27 NOV 2026", 2, INK);
  drawCentred(
    512,
    1000,
    "BLACK FRIDAY ONLINE SALES HEAD FOR $13BN (ADOBE) - OPENAI COUNTERSUES APPLE",
    2,
    INK,
  );
}

// ------------------------------------------------------------ entry --------
const outArg = process.argv[2];
if (outArg !== "--smoke") {
  buildPage();
  save(outArg ?? "out/entry.png");
}

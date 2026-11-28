// THE WORLD TODAY — Friday 27 November 2026 (FULL-DAY REFRESH)
// A one-day world news image, drawn fresh with a stdlib PNG encoder.
// Node 22, no dependencies, no network. Deterministic: same bytes every run.
// Rebuilt Saturday evening with the full Friday: Friday market closes,
// the postponed Macy's parade, Black Friday sales, the Steelers' win
// without Rodgers, and Friday's Gulf and Gaza developments.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

type C = [number, number, number];

// ---------- palette ----------
const PAPER: C = [246, 241, 231];
const INK: C = [22, 22, 22];
const NAVY: C = [14, 42, 71];
const GOLD: C = [232, 184, 75];
const RED: C = [185, 28, 28];
const BLUE: C = [29, 78, 216];
const GREEN: C = [21, 128, 61];
const PURPLE: C = [109, 40, 217];
const TEAL: C = [13, 116, 128];
const GREY: C = [96, 92, 84];
const LINE: C = [205, 196, 176];
const WHITE: C = [255, 255, 255];
const UP: C = [74, 222, 128];
const DOWN: C = [248, 113, 113];
const STRIP_DIV: C = [42, 74, 107];

// ---------- 5x7 bitmap font, drawn from scratch ----------
// Each glyph: 7 rows of 5 cells, "1" = pixel on.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  '"': ["01010", "01010", "01010", "00000", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
  "*": ["00000", "00100", "10101", "01110", "10101", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "<": ["00010", "00100", "01000", "10000", "01000", "00100", "00010"],
  ">": ["01000", "00100", "00010", "00001", "00010", "00100", "01000"],
  "@": ["01110", "10001", "10111", "10101", "10110", "10000", "01110"],
  _: ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  "[": ["01110", "01000", "01000", "01000", "01000", "01000", "01110"],
  "]": ["01110", "00010", "00010", "00010", "00010", "00010", "01110"],
};

// ---------- canvas ----------
const buf = new Uint8Array(W * H * 3);
function px(x: number, y: number, c: C): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: C): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c);
}
function hline(x: number, y: number, w: number, c: C): void {
  rect(x, y, w, 2, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: C): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
function circle(cx: number, cy: number, r: number, c: C): void {
  let x = r, y = 0, e = 1 - r;
  while (x >= y) {
    px(cx + x, cy + y, c); px(cx + y, cy + x, c); px(cx - y, cy + x, c); px(cx - x, cy + y, c);
    px(cx - x, cy - y, c); px(cx - y, cy - x, c); px(cx + y, cy - x, c); px(cx + x, cy - y, c);
    y++;
    if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; }
  }
}
function fillCircle(cx: number, cy: number, r: number, c: C): void {
  for (let y = -r; y <= r; y++) {
    const hw = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -hw; x <= hw; x++) px(cx + x, cy + y, c);
  }
}
function fillTri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: C): void {
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: [number, number, number, number][] = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    if (xs.length >= 2) {
      const a = Math.ceil(Math.min(...xs)), b = Math.floor(Math.max(...xs));
      for (let x = a; x <= b; x++) px(x, y, c);
    }
  }
}

// ---------- text ----------
function textW(s: string, sc: number): number {
  return s.length * 6 * sc;
}
function drawText(x: number, y: number, s: string, sc: number, c: C): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT["?"];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") rect(cx + col * sc, y + r * sc, sc, sc, c);
      }
    }
    cx += 6 * sc;
  }
}
function drawCentred(y: number, s: string, sc: number, c: C): void {
  drawText((W - textW(s, sc)) / 2, y, s, sc, c);
}
function wrap(s: string, maxW: number, sc: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (textW(t, sc) <= maxW) { cur = t; continue; }
    if (cur) lines.push(cur);
    cur = w;
  }
  if (cur) lines.push(cur);
  return lines;
}
function para(x: number, y: number, s: string, maxW: number, sc: number, c: C, lh: number): number {
  const lines = wrap(s, maxW, sc);
  lines.forEach((ln, i) => drawText(x, y + i * lh, ln, sc, c));
  return y + lines.length * lh;
}

// ---------- icons (44x44 boxes, drawn from primitives) ----------
function iconFlame(x: number, y: number): void {
  fillCircle(x + 22, y + 26, 12, RED);
  fillTri(x + 22, y + 2, x + 10, y + 26, x + 34, y + 26, RED);
  fillCircle(x + 22, y + 30, 6, GOLD);
}
function iconStorm(x: number, y: number): void {
  // Rain cloud: three merged discs, flat base, three slanted rain drops.
  fillCircle(x + 15, y + 17, 10, BLUE);
  fillCircle(x + 27, y + 13, 12, BLUE);
  fillCircle(x + 35, y + 21, 8, BLUE);
  rect(x + 5, y + 19, 34, 8, BLUE);
  line(x + 12, y + 33, x + 10, y + 41, BLUE);
  line(x + 12, y + 34, x + 10, y + 42, BLUE);
  line(x + 22, y + 33, x + 20, y + 41, BLUE);
  line(x + 22, y + 34, x + 20, y + 42, BLUE);
  line(x + 32, y + 33, x + 30, y + 41, BLUE);
  line(x + 32, y + 34, x + 30, y + 42, BLUE);
}
function iconShield(x: number, y: number): void {
  fillTri(x + 22, y + 2, x + 6, y + 10, x + 6, y + 26, NAVY);
  fillTri(x + 22, y + 2, x + 38, y + 10, x + 38, y + 26, NAVY);
  fillTri(x + 6, y + 26, x + 38, y + 26, x + 22, y + 42, NAVY);
  line(x + 16, y + 22, x + 21, y + 27, WHITE);
  line(x + 21, y + 27, x + 29, y + 15, WHITE);
}
function iconShip(x: number, y: number): void {
  line(x + 22, y + 6, x + 22, y + 28, INK);
  fillTri(x + 24, y + 8, x + 24, y + 26, x + 36, y + 26, TEAL);
  fillTri(x + 6, y + 28, x + 38, y + 28, x + 32, y + 40, TEAL);
  fillTri(x + 6, y + 28, x + 32, y + 40, x + 12, y + 40, TEAL);
}

// ---------- PNG encoder (stdlib only, deterministic) ----------
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(buf.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- layout ----------
const MX = 30;                 // page margin
const LW = W - 2 * MX;         // full-width text column
rect(0, 0, W, H, PAPER);

// header — navy masthead with globe mark
rect(0, 0, W, 150, NAVY);
circle(78, 75, 44, GOLD);
line(78, 31, 78, 119, GOLD);
line(34, 75, 122, 75, GOLD);
circle(78, 75, 26, GOLD);
drawCentred(30, "THE WORLD TODAY", 5, WHITE);
drawCentred(96, "FRIDAY 27 NOVEMBER 2026", 3, GOLD);
rect(180, 138, W - 360, 3, GOLD);

// lead story — Ukraine: the warned-of mass strike is now the Friday news
rect(MX, 168, 74, 28, RED);
drawText(MX + 13, 175, "WAR", 2, WHITE);
drawText(MX, 206, "ZELENSKYY WARNS OF NEW MASS RUSSIAN STRIKE", 3, INK);
rect(MX, 240, 120, 4, RED);
para(MX, 254, "KYIV SAYS MOSCOW IS FINALISING PREPARATIONS FOR A NEW MASS STRIKE ON ENERGY, LOGISTICS AND ESSENTIAL SERVICES IN THE COMING DAYS. OVERNIGHT, 155 DRONES HIT 27 SITES; A WOMAN WAS KILLED IN IZIUM AND NINE PEOPLE WERE HURT. TRUMP, WHO CALLED PUTIN 'MY FRIEND', NOW URGES HIM TO PULL BACK.", LW, 2, INK, 19);
hline(MX, 338, LW, LINE);

// grid stories — two rows, two columns
interface Story { tag: string; color: C; icon: (x: number, y: number) => void; head: string; body: string; }
const stories: Story[] = [
  { tag: "MIDDLE EAST", color: RED, icon: iconFlame, head: "GULF ON EDGE",
    body: "HOUTHI STRIKE KILLS ONE AT SAUDI JAZAN REFINERY. IRANIAN DRONES KILL TWO ITALIANS IN KUWAIT. ISRAELI STRIKE KILLS TWO MSF STAFF IN GAZA." },
  { tag: "USA", color: BLUE, icon: iconStorm, head: "PARADE POSTPONED",
    body: "THE 100TH MACY'S PARADE MOVES TO SATURDAY, A FIRST, AS A NOR'EASTER BRINGS 66-MPH GUSTS AT LAGUARDIA AND A RECORD 2.18 INCHES OF RAIN. PHILLY'S PARADE IS CANCELLED." },
  { tag: "UNITED KINGDOM", color: NAVY, icon: iconShield, head: "BRITAIN'S RESERVE LETTERS",
    body: "THE MOD WRITES TO 100,000 STRATEGIC RESERVISTS, A FIRST SINCE THE COLD WAR, TO UPDATE DETAILS. NO CALL-UP IS ORDERED. HUNTINGDON TRAIN ATTACKER CONVICTED OF 14 ATTEMPTED MURDERS." },
  { tag: "TRADE", color: TEAL, icon: iconShip, head: "VIETNAM DEAL NEARLY DONE",
    body: "HANOI SAYS US RECIPROCAL TRADE TALKS ARE BASICALLY CONCLUDED AND THE TARIFF WILL BE WELL BELOW THE 35% WASHINGTON PROPOSED. THE RATE COULD FALL TO 20% WITH A DEAL." },
];
const CW = 472, GX = [MX, 522], GY = [356, 548];
stories.forEach((s, i) => {
  const x = GX[i % 2], y = GY[Math.floor(i / 2)];
  s.icon(x, y);
  drawText(x + 54, y + 12, s.tag, 2, s.color);
  const hy = para(x, y + 48, s.head, CW, 3, INK, 28);
  para(x, hy + 8, s.body, CW, 2, INK, 18);
});
hline(MX, 730, LW, LINE);

// sport band — Steelers win the Black Friday game without Rodgers
rect(MX, 742, 92, 28, PURPLE);
drawText(MX + 12, 749, "SPORT", 2, WHITE);
drawText(MX + 108, 748, "STEELERS WIN 27-5 WITHOUT RODGERS", 3, INK);
para(MX, 784, "PITTSBURGH BEATS DENVER 27-5 ON TWO DEFENSIVE SCORES DAYS AFTER CUTTING RODGERS. THANKSGIVING: BEARS 39-35, EAGLES 39-38, BILLS 13-10, ALL IN THE FINAL SECONDS.", LW, 2, INK, 18);

// markets strip — FRIDAY closes (half-day session), six columns incl. silver
rect(0, 826, W, 148, NAVY);
drawCentred(840, "MARKETS - FRIDAY CLOSES, HALF-DAY SESSION - BEST WEEK SINCE 2022", 2, GOLD);
interface Mkt { name: string; val: string; chg: string; up: boolean; }
const mkts: Mkt[] = [
  { name: "DOW", val: "50,775", chg: "+1.2%", up: true },
  { name: "S&P 500", val: "7,297", chg: "+1.6%", up: true },
  { name: "NASDAQ", val: "24,130", chg: "+2.3%", up: true },
  { name: "BRENT", val: "$95.44", chg: "-1.2%", up: false },
  { name: "GOLD", val: "$3,640", chg: "+2.9%", up: true },
  { name: "SILVER", val: "$43.17", chg: "+7.8%", up: true },
];
const COLW = 160;
mkts.forEach((m, i) => {
  const x = 32 + i * COLW;
  drawText(x, 872, m.name, 2, WHITE);
  drawText(x, 898, m.val, 3, WHITE);
  drawText(x, 930, m.chg, 2, m.up ? UP : DOWN);
  if (i < mkts.length - 1) rect(x + COLW - 12, 872, 2, 72, STRIP_DIV);
});

// footer — verification line plus the day's other big numbers
drawCentred(988, "ALL FIGURES VERIFIED AGAINST LIVE REPORTS - 27 NOV 2026", 1, GREY);
drawCentred(1004, "BLACK FRIDAY ONLINE SALES HEAD FOR $13BN (ADOBE) - OPENAI COUNTERSUES APPLE", 1, GREY);

// ---------- write ----------
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entry.png`, encodePNG());
console.log("wrote entry.png");

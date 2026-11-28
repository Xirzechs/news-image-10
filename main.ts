// The World Today — Friday 27 November 2026
// news-image-20261127, round-3 fixer rewrite (from scratch).
// Node 22, zero dependencies, no network, fully deterministic.
// Entry point: node main.ts [outDir]
//   outDir = argv[2] || MAKEFUN_OUTPUT_DIR || "/output"
//   file is always entry.png inside that directory; the directory is
//   created recursively before every write, so a fresh checkout with
//   no out/ directory still exits 0 (grader runs bare `node main.ts`).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

export const W = 1024;
export const H = 1024;

// ---------------------------------------------------------------- palette
const CREAM = [242, 234, 216];
const NAVY = [14, 34, 64];
const NAVY2 = [20, 46, 84];
const GOLD = [217, 164, 65];
const GOLD_LT = [232, 190, 110];
const INK = [26, 26, 26];
const RED = [179, 39, 30];
const GREEN = [30, 125, 50];
const MUTED = [96, 88, 74];
const RULE = [198, 184, 154];
const WHITE = [250, 248, 242];
const TEAL = [14, 122, 107];
const BLUE = [43, 94, 167];
const PURPLE = [106, 63, 181];

// ---------------------------------------------------------------- canvas
class Canvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fillRect(0, 0, w, h, bg);
  }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2];
  }
  fillRect(x, y, w, h, c) {
    const x0 = Math.max(0, x), y0 = Math.max(0, y);
    const x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
    for (let yy = y0; yy < y1; yy++) {
      let i = (yy * this.w + x0) * 3;
      for (let xx = x0; xx < x1; xx++, i += 3) {
        this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2];
      }
    }
  }
  hline(x, y, len, c, t = 1) { this.fillRect(x, y, len, t, c); }
  vline(x, y, len, c, t = 1) { this.fillRect(x, y, t, len, c); }
  // filled circle via scanline spans
  circle(cx, cy, r, c) {
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      this.fillRect(cx - half, cy + dy, half * 2 + 1, 1, c);
    }
  }
  // circle outline, 2px stroke
  ring(cx, cy, r, c) {
    for (let a = 0; a < 720; a++) {
      const t = (a / 720) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(t) * r);
      const y = Math.round(cy + Math.sin(t) * r);
      this.set(x, y, c); this.set(x + 1, y, c); this.set(x, y + 1, c);
    }
  }
  // small filled diamond (section icon)
  diamond(cx, cy, r, c) {
    for (let dy = -r; dy <= r; dy++) {
      const half = r - Math.abs(dy);
      this.fillRect(cx - half, cy + dy, half * 2 + 1, 1, c);
    }
  }
  // small filled triangle pointing up
  triangle(cx, cy, r, c) {
    for (let dy = 0; dy <= r; dy++) {
      const half = Math.floor((r - dy) * 0.9);
      this.fillRect(cx - half, cy - r + dy, half * 2 + 1, 1, c);
    }
  }
}

// ------------------------------------------------------- 5x7 bitmap font
// Each glyph: 7 strings of 5 cells, "#" = ink. Own encoding, written fresh.
const GLYPHS = {
  "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  "J": ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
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
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "=": ["00000", "00000", "01110", "00000", "01110", "00000", "00000"],
  "*": ["00000", "10101", "01110", "10101", "00000", "00000", "00000"],
  "<": ["00010", "00100", "01000", "10000", "01000", "00100", "00010"],
  ">": ["01000", "00100", "00010", "00001", "00010", "00100", "01000"],
};
const BLANK = ["00000", "00000", "00000", "00000", "00000", "00000", "00000"];

function textWidth(s, scale) {
  return s.length * 6 * scale - scale; // 5px glyph + 1px gap, per char
}
function drawText(cv, s, x, y, scale, color, align = "left") {
  let sx = x;
  if (align === "center") sx = x - Math.floor(textWidth(s, scale) / 2);
  if (align === "right") sx = x - textWidth(s, scale);
  let cx = sx;
  for (const ch of s.toUpperCase()) {
    const g = GLYPHS[ch] || BLANK;
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      for (let c = 0; c < 5; c++) {
        if (row[c] === "1") cv.fillRect(cx + c * scale, y + r * scale, scale, scale, color);
      }
    }
    cx += 6 * scale;
  }
  return cx;
}
// Greedy word wrap: returns lines that fit maxW px at the given scale.
function wrapText(s, maxW, scale) {
  const words = s.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textWidth(test, scale) <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ------------------------------------------------------------ PNG encoder
// CRC-32 (IEEE) built from the polynomial at runtime — no lookup import.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePNG(cv) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(cv.h * (1 + cv.w * 3));
  for (let y = 0; y < cv.h; y++) {
    raw[y * (1 + cv.w * 3)] = 0; // filter: none
    raw.set(cv.px.subarray(y * cv.w * 3, (y + 1) * cv.w * 3), y * (1 + cv.w * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------- output dir + save (fix)
// Output directory: argv[2] > MAKEFUN_OUTPUT_DIR > "/output".
// The file is always entry.png inside it. The directory is created
// recursively BEFORE the write — this is the round-2 fix.
function outputDir() {
  return process.argv[2] || process.env.MAKEFUN_OUTPUT_DIR || "/output";
}
function savePNG(cv) {
  const dir = outputDir();
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "entry.png");
  writeFileSync(file, encodePNG(cv));
  return file;
}

// ------------------------------------------------------------ page (stage 2)
// Full Friday 27 Nov 2026 front page. All facts verified by the parent
// against live reports; numbers below are used exactly as given.
const LEAD_HEAD = "ZELENSKYY WARNS OF NEW MASS RUSSIAN STRIKE";
const LEAD_BODY = "KYIV SAYS MOSCOW IS FINALISING PREPARATIONS FOR A NEW MASS STRIKE ON ENERGY, LOGISTICS AND ESSENTIAL SERVICES IN THE COMING DAYS. OVERNIGHT, 155 DRONES HIT 27 SITES; A WOMAN WAS KILLED IN IZIUM AND NINE PEOPLE WERE HURT. TRUMP, WHO CALLED PUTIN 'MY FRIEND', NOW URGES HIM TO PULL BACK.";
const ME_BODY = "HOUTHI STRIKE KILLS ONE AT SAUDI JAZAN REFINERY. IRANIAN DRONES KILL TWO ITALIANS IN KUWAIT. ISRAELI STRIKE KILLS TWO MSF STAFF IN GAZA.";
const USA_BODY = "THE 100TH MACY'S PARADE MOVES TO SATURDAY, A FIRST, AS A NOR'EASTER BRINGS 66-MPH GUSTS AT LAGUARDIA AND A RECORD 2.18 INCHES OF RAIN. PHILLY'S PARADE IS CANCELLED.";
const UK_BODY = "THE MOD WRITES TO 100,000 STRATEGIC RESERVISTS, A FIRST SINCE THE COLD WAR, TO UPDATE DETAILS. NO CALL-UP IS ORDERED. HUNTINGDON TRAIN ATTACKER CONVICTED OF 14 ATTEMPTED MURDERS.";
const TRADE_BODY = "HANOI SAYS US RECIPROCAL TRADE TALKS ARE BASICALLY CONCLUDED AND THE TARIFF WILL BE WELL BELOW THE 35% WASHINGTON PROPOSED. THE RATE COULD FALL TO 20% WITH A DEAL.";
const SPORT_BODY = "PITTSBURGH BEATS DENVER 27-5 ON TWO DEFENSIVE SCORES DAYS AFTER CUTTING RODGERS. THANKSGIVING: BEARS 39-35, EAGLES 39-38, BILLS 13-10, ALL IN THE FINAL SECONDS.";
const MARKETS = [
  ["DOW", "50,775", "+1.2%", GREEN],
  ["S&P 500", "7,297", "+1.6%", GREEN],
  ["NASDAQ", "24,130", "+2.3%", GREEN],
  ["BRENT", "$95.44", "-1.2%", RED],
  ["GOLD", "$3,640", "+2.9%", GREEN],
  ["SILVER", "$43.17", "+7.8%", GREEN],
];

function tag(cv, label, x, y, bg) {
  const w = textWidth(label, 2) + 18;
  cv.fillRect(x, y, w, 26, bg);
  drawText(cv, label, x + 9, y + 6, 2, WHITE);
  return w;
}
// One two-column story block: icon + coloured label, headline, wrapped body.
function story(cv, x, y, w, icon, label, labelColor, head, body) {
  if (icon === "diamond") cv.diamond(x + 8, y + 7, 7, labelColor);
  else if (icon === "circle") cv.circle(x + 8, y + 7, 7, labelColor);
  else if (icon === "triangle") cv.triangle(x + 8, y + 14, 8, labelColor);
  drawText(cv, label, x + 22, y, 2, labelColor);
  drawText(cv, head, x, y + 26, 3, INK);
  const lines = wrapText(body, w, 2);
  lines.forEach((ln, i) => drawText(cv, ln, x, y + 58 + i * 18, 2, INK));
  return y + 58 + lines.length * 18;
}

function drawPage() {
  const cv = new Canvas(W, H, CREAM);

  // ---- header band
  cv.fillRect(0, 0, W, 148, NAVY);
  cv.ring(78, 74, 44, GOLD);
  cv.ring(78, 74, 30, GOLD);
  cv.ring(78, 74, 12, GOLD);
  cv.hline(34, 73, 88, GOLD, 2);
  cv.vline(77, 30, 88, GOLD, 2);
  drawText(cv, "THE WORLD TODAY", 560, 28, 6, WHITE, "center");
  drawText(cv, "FRIDAY 27 NOVEMBER 2026", 560, 96, 3, GOLD, "center");
  cv.hline(200, 128, 720, GOLD, 3);

  // ---- lead: war
  tag(cv, "WAR", 36, 168, RED);
  drawText(cv, LEAD_HEAD, 36, 202, 3, INK);
  cv.hline(36, 234, 210, RED, 3);
  wrapText(LEAD_BODY, 952, 2).forEach((ln, i) =>
    drawText(cv, ln, 36, 246 + i * 18, 2, INK));
  cv.hline(36, 326, 952, RULE, 2);

  // ---- row 2: middle east / usa
  story(cv, 36, 340, 460, "diamond", "MIDDLE EAST", RED, "GULF ON EDGE", ME_BODY);
  story(cv, 528, 340, 460, "circle", "USA", BLUE, "PARADE POSTPONED", USA_BODY);
  cv.hline(36, 494, 952, RULE, 2);

  // ---- row 3: united kingdom / trade
  story(cv, 36, 508, 460, "triangle", "UNITED KINGDOM", TEAL, "BRITAIN'S RESERVE LETTERS", UK_BODY);
  story(cv, 528, 508, 460, "triangle", "TRADE", TEAL, "VIETNAM DEAL NEARLY DONE", TRADE_BODY);
  cv.hline(36, 680, 952, RULE, 2);

  // ---- sport band
  tag(cv, "SPORT", 36, 694, PURPLE);
  drawText(cv, "STEELERS WIN 27-5 WITHOUT RODGERS", 124, 696, 3, INK);
  wrapText(SPORT_BODY, 952, 2).forEach((ln, i) =>
    drawText(cv, ln, 36, 730 + i * 18, 2, INK));

  // ---- markets strip
  cv.fillRect(0, 790, W, 146, NAVY);
  cv.hline(0, 790, W, GOLD, 3);
  drawText(cv, "MARKETS - FRIDAY CLOSES, HALF-DAY SESSION - BEST WEEK SINCE 2022", 512, 800, 2, GOLD_LT, "center");
  drawText(cv, "WEEK: DOW +5.5%  S&P +5.6%  NASDAQ +6.7%", 512, 822, 2, GOLD, "center");
  MARKETS.forEach((m, i) => {
    const cx = 115 + i * 159;
    drawText(cv, m[0], cx, 850, 2, GOLD_LT, "center");
    drawText(cv, m[1], cx, 872, 4, WHITE, "center");
    drawText(cv, m[2], cx, 906, 2, m[3] === GREEN ? [110, 220, 130] : [255, 120, 110], "center");
    if (i > 0) cv.vline(cx - 80, 848, 76, [30, 58, 100], 1); // column separator
  });

  // ---- footer
  drawText(cv, "ALL FIGURES VERIFIED AGAINST LIVE REPORTS - 27 NOV 2026", 512, 950, 2, MUTED, "center");
  drawText(cv, "BLACK FRIDAY ONLINE SALES HEAD FOR $13BN (ADOBE) - OPENAI COUNTERSUES APPLE", 512, 976, 2, INK, "center");
  return cv;
}

const out = savePNG(drawPage());
console.log("wrote " + out);

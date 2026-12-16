import { deflateSync } from "zlib";
import { writeFileSync } from "fs";

// Minimal PNG encoder (RGBA, no filtering per-row filter byte 0).
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixels) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 4 + 1);
    raw[rowOff] = 0;
    pixels.copy(raw, rowOff + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Draw: near-black tile (#0A0A0A — the app's dark-first background) with a
// hot-orange top-view plane glyph (#FF5A1F — the CTA accent). The icon must
// match the app it opens.
function draw(size, maskable) {
  const px = Buffer.alloc(size * size * 4);
  const bg = [10, 10, 10];        // #0A0A0A near-black
  const white = [255, 90, 31];    // #FF5A1F hot orange
  const pad = maskable ? size * 0.16 : size * 0.06;
  const r = size * 0.18;
  const inRoundRect = (x, y) => {
    if (x < pad || y < pad || x >= size - pad || y >= size - pad) return false;
    const cx = Math.max(pad + r - x, 0, x - (size - pad - r));
    const cy = Math.max(pad + r - y, 0, y - (size - pad - r));
    return cx * cx + cy * cy <= r * r || (x >= pad + r && x < size - pad - r) || (y >= pad + r && y < size - pad - r);
  };
  // Top-view airplane silhouette (nose up), normalized coords, symmetric.
  const plane = [
    [0.500, 0.060], [0.543, 0.105], [0.558, 0.285],
    [0.940, 0.600], [0.940, 0.680], [0.568, 0.575],
    [0.572, 0.775], [0.715, 0.895], [0.715, 0.950], [0.500, 0.880],
    [0.285, 0.950], [0.285, 0.895], [0.428, 0.775],
    [0.432, 0.575], [0.060, 0.680], [0.060, 0.600],
    [0.442, 0.285], [0.457, 0.105],
  ];
  const inPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      if (!inRoundRect(x, y)) { px[o + 3] = 0; continue; }
      const nx = x / size, ny = y / size;
      const col = inPoly(nx, ny, plane) ? white : bg;
      px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
    }
  }
  return png(size, px);
}

const out = process.argv[2];
writeFileSync(`${out}/icon-192.png`, draw(192, false));
writeFileSync(`${out}/icon-512.png`, draw(512, false));
writeFileSync(`${out}/icon-maskable-512.png`, draw(512, true));
writeFileSync(`${out}/apple-touch-icon.png`, draw(180, false));
console.log("icons written to", out);

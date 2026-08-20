// Zero-dependency PNG icon generator: rounded amber square with a folded corner.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const table = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c >>> 0;
}
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
};

const png = (w, h, rgba) => {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
};

const insideRounded = (px, py, s, r) => {
  const half = s / 2;
  const qx = Math.abs(px - half) - (half - r);
  const qy = Math.abs(py - half) - (half - r);
  const dx = Math.max(qx, 0);
  const dy = Math.max(qy, 0);
  return Math.hypot(dx, dy) + Math.min(Math.max(qx, qy), 0) - r <= 0;
};

const BASE = [0xff, 0xb5, 0x00];
const FOLD = [0xdf, 0x9d, 0x00];

const icon = (s) => {
  const buf = Buffer.alloc(s * s * 4);
  const r = Math.max(1.5, s * 0.1);
  const fold = s * 0.3;
  const ss = 4;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      let cover = 0;
      let foldCover = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = x + (sx + 0.5) / ss;
          const py = y + (sy + 0.5) / ss;
          if (!insideRounded(px, py, s, r)) continue;
          if (px + py > 2 * s - fold) continue; // dog-ear cut
          cover++;
          if (px > s - fold && py > s - fold) foldCover++;
        }
      }
      const a = cover / (ss * ss);
      if (a === 0) continue;
      const f = foldCover / Math.max(cover, 1);
      const i = (y * s + x) * 4;
      buf[i] = Math.round(BASE[0] * (1 - f) + FOLD[0] * f);
      buf[i + 1] = Math.round(BASE[1] * (1 - f) + FOLD[1] * f);
      buf[i + 2] = Math.round(BASE[2] * (1 - f) + FOLD[2] * f);
      buf[i + 3] = Math.round(a * 255);
    }
  }
  return png(s, s, buf);
};

for (const s of [16, 32, 48, 128]) {
  writeFileSync(`dist/icon-${s}.png`, icon(s));
}
console.log('icons written');

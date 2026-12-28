import assert from "node:assert/strict";
import test from "node:test";
import { injectPngDpi } from "./png-dpi.js";

function minimalPng(): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(12 + 13);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write("IHDR", 4, "ascii");
  ihdr.writeUInt32BE(1, 8);  // width
  ihdr.writeUInt32BE(1, 12); // height
  ihdr.writeUInt8(8, 16);    // bit depth
  ihdr.writeUInt8(2, 17);    // RGB
  // CRC left 0 for synthetic minimal header
  const iend = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  return Buffer.concat([sig, ihdr, iend]);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function countChunk(buf: Buffer, name: string): number {
  let pos = 8;
  let count = 0;
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    if (buf.toString("ascii", pos + 4, pos + 8) === name) count++;
    pos += 12 + len;
  }
  return count;
}

test("injectPngDpi inserts valid 300-DPI pHYs chunk at byte offset 33 and is idempotent", () => {
  const once = injectPngDpi(minimalPng(), 300);
  assert.equal(once.readUInt32BE(33), 9, "pHYs data length must be 9");
  assert.equal(once.toString("ascii", 37, 41), "pHYs");
  assert.equal(once.readUInt32BE(41), 11811, "pixels per meter X for 300 DPI");
  assert.equal(once.readUInt32BE(45), 11811, "pixels per meter Y for 300 DPI");
  assert.equal(once.readUInt8(49), 1, "unit must be meter");
  assert.equal(once.readUInt32BE(50), crc32(once.subarray(37, 50)), "pHYs CRC-32 must match");
  assert.equal(countChunk(once, "pHYs"), 1);

  const twice = injectPngDpi(once, 300);
  assert.equal(countChunk(twice, "pHYs"), 1, "calling twice must not duplicate pHYs");
  assert.deepEqual(twice, once);
});

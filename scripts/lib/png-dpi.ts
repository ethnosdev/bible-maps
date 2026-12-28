const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Inject (or replace) a PNG `pHYs` chunk encoding `dpi` pixels-per-inch in metric units
 * (pixels per meter = round(dpi / 0.0254)).
 */
export function injectPngDpi(png: Buffer, dpi = 300): Buffer {
  if (png.length < 33 || !png.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error("Input is not a valid PNG buffer");
  }
  const ppm = Math.round(dpi / 0.0254);
  const typeAndData = Buffer.alloc(4 + 9);
  typeAndData.write("pHYs", 0, "ascii");
  typeAndData.writeUInt32BE(ppm, 4); // pixels per unit, X
  typeAndData.writeUInt32BE(ppm, 8); // pixels per unit, Y
  typeAndData.writeUInt8(1, 12); // unit = meter

  const chunk = Buffer.alloc(4 + typeAndData.length + 4);
  chunk.writeUInt32BE(9, 0);
  typeAndData.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(typeAndData), 4 + typeAndData.length);

  // Strip any existing pHYs chunk and insert immediately after IHDR (chunk 0).
  const parts: Buffer[] = [png.subarray(0, 8)];
  let pos = 8;
  let inserted = false;
  while (pos + 12 <= png.length) {
    const len = png.readUInt32BE(pos);
    const total = 12 + len;
    const type = png.toString("ascii", pos + 4, pos + 8);
    if (type !== "pHYs") {
      parts.push(png.subarray(pos, pos + total));
    }
    if (type === "IHDR" && !inserted) {
      parts.push(chunk);
      inserted = true;
    }
    pos += total;
  }
  return Buffer.concat(parts);
}

import { inflateSync } from "node:zlib";

export interface GeoTiff16 {
  width: number;
  height: number;
  /** Elevation grid in row-major order (row 0 = north edge, col 0 = west edge). */
  data: Int16Array;
  west: number;
  north: number;
  scaleX: number;
  scaleY: number;
  nodata: number;
}

const TYPE_SIZES: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  6: 1, // SBYTE
  7: 1, // UNDEFINED
  8: 2, // SSHORT
  9: 4, // SLONG
  10: 8, // SRATIONAL
  11: 4, // FLOAT
  12: 8, // DOUBLE
};

/**
 * Minimal, dependency-free reader for 16-bit signed integer GeoTIFFs (tiled or striped,
 * uncompressed or zlib/deflate compression=8, predictor=1 or 2), tailored for NASA NASADEM tiles.
 */
export function parseGeoTiff16(buf: Buffer): GeoTiff16 {
  const byteOrder = buf.toString("ascii", 0, 2);
  const le = byteOrder === "II";
  if (!le && byteOrder !== "MM") {
    throw new Error(`Invalid TIFF byte order: ${byteOrder}`);
  }
  const u16 = (o: number) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o: number) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const f64 = (o: number) => (le ? buf.readDoubleLE(o) : buf.readDoubleBE(o));
  const i16 = (b: Buffer, o: number) => (le ? b.readInt16LE(o) : b.readInt16BE(o));

  if (u16(2) !== 42) throw new Error("Not a classic TIFF (magic != 42)");
  const ifdOff = u32(4);
  const entryCount = u16(ifdOff);

  const tags = new Map<number, { type: number; count: number; valOff: number }>();
  for (let i = 0; i < entryCount; i++) {
    const off = ifdOff + 2 + i * 12;
    const tag = u16(off);
    const type = u16(off + 2);
    const count = u32(off + 4);
    const byteLen = count * (TYPE_SIZES[type] ?? 1);
    const valOff = byteLen <= 4 ? off + 8 : u32(off + 8);
    tags.set(tag, { type, count, valOff });
  }

  const readNums = (tag: number): number[] => {
    const t = tags.get(tag);
    if (!t) return [];
    const out: number[] = [];
    for (let i = 0; i < t.count; i++) {
      const o = t.valOff + i * (TYPE_SIZES[t.type] ?? 1);
      if (t.type === 3) out.push(u16(o));
      else if (t.type === 4) out.push(u32(o));
      else if (t.type === 12) out.push(f64(o));
      else if (t.type === 1) out.push(buf.readUInt8(o));
      else throw new Error(`Unsupported TIFF tag ${tag} field type ${t.type}`);
    }
    return out;
  };

  const readAscii = (tag: number): string | undefined => {
    const t = tags.get(tag);
    if (!t) return undefined;
    return buf.toString("ascii", t.valOff, t.valOff + t.count).replace(/\0+$/, "");
  };

  const width = readNums(256)[0]!;
  const height = readNums(257)[0]!;
  const bitsPerSample = readNums(258)[0] ?? 16;
  const compression = readNums(259)[0] ?? 1;
  const predictor = readNums(317)[0] ?? 1;
  const pixelScale = readNums(33550);
  const tiepoint = readNums(33922);
  const nodataStr = readAscii(42113);
  const nodata = nodataStr !== undefined && nodataStr !== "" ? Number(nodataStr) : -32768;

  if (bitsPerSample !== 16) throw new Error(`Expected 16-bit GeoTIFF, got ${bitsPerSample}-bit`);
  if (compression !== 1 && compression !== 8 && compression !== 32946) {
    throw new Error(`Unsupported TIFF compression: ${compression}`);
  }
  if (predictor !== 1 && predictor !== 2) {
    throw new Error(`Unsupported TIFF predictor: ${predictor}`);
  }

  const data = new Int16Array(width * height);
  const decodeChunk = (raw: Buffer): Buffer =>
    compression === 1 ? raw : inflateSync(raw);

  const applyRowPredictor = (chunk: Buffer, chunkW: number, chunkH: number): Int16Array => {
    const vals = new Int16Array(chunkW * chunkH);
    for (let r = 0; r < chunkH; r++) {
      let acc = 0;
      for (let c = 0; c < chunkW; c++) {
        const idx = r * chunkW + c;
        const v = i16(chunk, idx * 2);
        if (predictor === 2) {
          acc = ((acc + v) << 16) >> 16;
          vals[idx] = acc;
        } else {
          vals[idx] = v;
        }
      }
    }
    return vals;
  };

  const tileW = readNums(322)[0];
  const tileH = readNums(323)[0];
  if (tileW && tileH) {
    const offsets = readNums(324);
    const counts = readNums(325);
    const tilesAcross = Math.ceil(width / tileW);
    for (let ti = 0; ti < offsets.length; ti++) {
      const tx = (ti % tilesAcross) * tileW;
      const ty = Math.floor(ti / tilesAcross) * tileH;
      const raw = buf.subarray(offsets[ti]!, offsets[ti]! + counts[ti]!);
      const vals = applyRowPredictor(decodeChunk(raw), tileW, tileH);
      const maxR = Math.min(tileH, height - ty);
      const maxC = Math.min(tileW, width - tx);
      for (let r = 0; r < maxR; r++) {
        const dstOff = (ty + r) * width + tx;
        const srcOff = r * tileW;
        for (let c = 0; c < maxC; c++) data[dstOff + c] = vals[srcOff + c]!;
      }
    }
  } else {
    const rowsPerStrip = readNums(278)[0] ?? height;
    const offsets = readNums(273);
    const counts = readNums(279);
    for (let si = 0; si < offsets.length; si++) {
      const sy = si * rowsPerStrip;
      const h = Math.min(rowsPerStrip, height - sy);
      const raw = buf.subarray(offsets[si]!, offsets[si]! + counts[si]!);
      const vals = applyRowPredictor(decodeChunk(raw), width, h);
      data.set(vals, sy * width);
    }
  }

  return {
    width,
    height,
    data,
    west: tiepoint[3] ?? 0,
    north: tiepoint[4] ?? 0,
    scaleX: pixelScale[0] ?? 1 / 3600,
    scaleY: pixelScale[1] ?? 1 / 3600,
    nodata,
  };
}

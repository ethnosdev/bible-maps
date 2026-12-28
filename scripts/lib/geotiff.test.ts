import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { parseGeoTiff16 } from "./geotiff.js";

/** Build a tiny valid little-endian tiled deflate-compressed 16-bit signed GeoTIFF buffer. */
function buildSyntheticTiledGeoTiff(values: number[], width: number, height: number, predictor: 1 | 2): Buffer {
  const tileW = width;
  const tileH = height;
  const raw = Buffer.alloc(tileW * tileH * 2);
  for (let r = 0; r < tileH; r++) {
    let prev = 0;
    for (let c = 0; c < tileW; c++) {
      const idx = r * tileW + c;
      const v = values[idx]!;
      const encoded = predictor === 2 ? (((v - prev) << 16) >> 16) : v;
      raw.writeInt16LE(encoded, idx * 2);
      prev = v;
    }
  }
  const compressed = deflateSync(raw);

  // Layout: header (8) + IFD (2 + 12*12 + 4 = 150) + pixelScale (24) + tiepoint (48) + nodata (8) + tileData
  const entryCount = 12;
  const ifdOff = 8;
  const extraOff = ifdOff + 2 + entryCount * 12 + 4;
  const pixelScaleOff = extraOff;
  const tiepointOff = pixelScaleOff + 24;
  const nodataOff = tiepointOff + 48;
  const tileDataOff = nodataOff + 8;

  const buf = Buffer.alloc(tileDataOff + compressed.length);
  buf.write("II", 0, "ascii");
  buf.writeUInt16LE(42, 2);
  buf.writeUInt32LE(ifdOff, 4);
  buf.writeUInt16LE(entryCount, ifdOff);

  let pos = ifdOff + 2;
  const writeEntry = (tag: number, type: number, count: number, valOrOff: number) => {
    buf.writeUInt16LE(tag, pos);
    buf.writeUInt16LE(type, pos + 2);
    buf.writeUInt32LE(count, pos + 4);
    if (type === 3 && count === 1) buf.writeUInt16LE(valOrOff, pos + 8);
    else buf.writeUInt32LE(valOrOff, pos + 8);
    pos += 12;
  };

  writeEntry(256, 4, 1, width);          // ImageWidth
  writeEntry(257, 4, 1, height);         // ImageLength
  writeEntry(258, 3, 1, 16);             // BitsPerSample
  writeEntry(259, 3, 1, 8);              // Compression = Deflate
  writeEntry(317, 3, 1, predictor);      // Predictor (1 or 2)
  writeEntry(322, 4, 1, tileW);          // TileWidth
  writeEntry(323, 4, 1, tileH);          // TileLength
  writeEntry(324, 4, 1, tileDataOff);    // TileOffsets
  writeEntry(325, 4, 1, compressed.length); // TileByteCounts
  writeEntry(33550, 12, 3, pixelScaleOff); // ModelPixelScaleTag
  writeEntry(33922, 12, 6, tiepointOff);   // ModelTiepointTag
  writeEntry(42113, 2, 7, nodataOff);      // GDAL_NODATA

  buf.writeUInt32LE(0, pos); // next IFD = 0

  buf.writeDoubleLE(0.001, pixelScaleOff);
  buf.writeDoubleLE(0.001, pixelScaleOff + 8);
  buf.writeDoubleLE(0, pixelScaleOff + 16);

  buf.writeDoubleLE(0, tiepointOff);
  buf.writeDoubleLE(0, tiepointOff + 8);
  buf.writeDoubleLE(0, tiepointOff + 16);
  buf.writeDoubleLE(35.0, tiepointOff + 24);
  buf.writeDoubleLE(33.0, tiepointOff + 32);
  buf.writeDoubleLE(0, tiepointOff + 40);

  buf.write("-32768\0", nodataOff, "ascii");
  compressed.copy(buf, tileDataOff);
  return buf;
}

test("parseGeoTiff16 decodes tiled deflate-compressed 16-bit signed elevations for predictor=1 and predictor=2", () => {
  const elevs = [
    0, 12, 240, 810,
    -212, -216, 15, 300,
    -414, -414, -100, 50,
    0, 5, 10, -32768,
  ];
  for (const predictor of [1, 2] as const) {
    const tiff = parseGeoTiff16(buildSyntheticTiledGeoTiff(elevs, 4, 4, predictor));
    assert.equal(tiff.width, 4);
    assert.equal(tiff.height, 4);
    assert.equal(tiff.west, 35.0);
    assert.equal(tiff.north, 33.0);
    assert.equal(tiff.scaleX, 0.001);
    assert.equal(tiff.scaleY, 0.001);
    assert.equal(tiff.nodata, -32768);
    assert.deepEqual(Array.from(tiff.data), elevs);
  }
});

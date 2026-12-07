export type PhotoLocation = { time: number; lat: number; lon: number };

function exifBlock(jpeg: Uint8Array) {
  if (jpeg[0] !== 255 || jpeg[1] !== 216) return null;
  const view = new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength);
  for (let offset = 2; offset + 4 <= jpeg.length && jpeg[offset] === 255;) {
    const marker = jpeg[offset + 1];
    if (marker === 218 || marker === 217) break;
    const length = view.getUint16(offset + 2);
    const end = offset + 2 + length;
    if (length < 2 || end > jpeg.length) break;
    if (marker === 225 && length > 14 && String.fromCharCode(...jpeg.subarray(offset + 4, offset + 10)) === "Exif\0\0") {
      return new DataView(jpeg.buffer, jpeg.byteOffset + offset + 10, end - offset - 10);
    }
    offset = end;
  }
  return null;
}

function captureTime(value: string, offset: string) {
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(value);
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const iso = `${date}T${match[4]}`;
  const utc = Date.parse(`${iso}Z`);
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 19) !== iso) return null;
  if (offset) {
    if (!/^[+-]\d{2}:\d{2}$/.test(offset)) return null;
    const absolute = Date.parse(`${iso}${offset}`);
    return Number.isFinite(absolute) ? absolute : null;
  }
  return utc;
}

export function readPhotoLocation(jpeg: Uint8Array): PhotoLocation | null {
  const tiff = exifBlock(jpeg);
  if (!tiff || tiff.byteLength < 8) return null;
  const order = tiff.getUint16(0);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  const u16 = (at: number) => tiff.getUint16(at, little);
  const u32 = (at: number) => tiff.getUint32(at, little);
  const tagAt = (ifd: number, tag: number) => {
    if (ifd < 8 || ifd + 2 > tiff.byteLength) return 0;
    const entries = u16(ifd);
    if (ifd + 2 + entries * 12 > tiff.byteLength) return 0;
    for (let i = 0; i < entries; i++) {
      const at = ifd + 2 + i * 12;
      if (u16(at) === tag) return at;
    }
    return 0;
  };
  const pointer = (ifd: number, tag: number) => {
    const at = tagAt(ifd, tag);
    return at && u16(at + 2) === 4 && u32(at + 4) === 1 ? u32(at + 8) : 0;
  };
  const ascii = (ifd: number, tag: number) => {
    const at = tagAt(ifd, tag);
    if (!at || u16(at + 2) !== 2) return "";
    const count = u32(at + 4);
    const start = count <= 4 ? at + 8 : u32(at + 8);
    if (count > 32 || start + count > tiff.byteLength) return "";
    return new TextDecoder().decode(new Uint8Array(tiff.buffer, tiff.byteOffset + start, count)).split("\0")[0];
  };
  const degrees = (ifd: number, tag: number) => {
    const at = tagAt(ifd, tag);
    if (!at || u16(at + 2) !== 5 || u32(at + 4) !== 3) return NaN;
    const start = u32(at + 8);
    if (start + 24 > tiff.byteLength) return NaN;
    const [d, m, s] = [0, 8, 16].map((i) => u32(start + i) / u32(start + i + 4));
    return m < 60 && s < 60 ? d + m / 60 + s / 3600 : NaN;
  };
  if (u16(2) !== 42) return null;
  const root = u32(4);
  const exif = pointer(root, 0x8769);
  const gps = pointer(root, 0x8825);
  const time = captureTime(ascii(exif, 0x9003), ascii(exif, 0x9011));
  const ns = ascii(gps, 1);
  const ew = ascii(gps, 3);
  const lat = degrees(gps, 2) * (ns === "S" ? -1 : 1);
  const lon = degrees(gps, 4) * (ew === "W" ? -1 : 1);
  if (time == null || !/^[NS]$/.test(ns) || !/^[EW]$/.test(ew) || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  return { time, lat, lon };
}

export function matchPhotoLocation(photo: PhotoLocation, samples: readonly (PhotoLocation & { driveId: number })[]) {
  const scores = new Map<number, number>();
  const radians = Math.PI / 180;
  for (const point of samples) {
    const age = Math.abs(point.time - photo.time) / 1000;
    if (age > 600) continue;
    const sinLat = Math.sin((point.lat - photo.lat) * radians / 2);
    const sinLon = Math.sin((point.lon - photo.lon) * radians / 2);
    const h = sinLat ** 2 + Math.cos(point.lat * radians) * Math.cos(photo.lat * radians) * sinLon ** 2;
    const distance = 12_742_000 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
    if (distance > 300) continue;
    const score = distance + age / 2;
    scores.set(point.driveId, Math.min(scores.get(point.driveId) ?? Infinity, score));
  }
  const [first, second] = [...scores].sort((a, b) => a[1] - b[1]);
  return first && (!second || second[1] - first[1] >= 60) ? first[0] : null;
}

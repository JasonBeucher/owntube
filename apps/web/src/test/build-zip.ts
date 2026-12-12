import { deflateRawSync } from "node:zlib";

export type ZipFixtureFile = {
  path: string;
  content: string;
  /** 0 = stored, 8 = deflate. */
  method?: 0 | 8;
};

function setUint64(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value % 0x1_0000_0000, true);
  view.setUint32(offset + 4, Math.floor(value / 0x1_0000_0000), true);
}

function zip64Extra(
  uncompressedSize: number,
  compressedSize: number,
  localHeaderOffset: number,
): Uint8Array {
  const view = new DataView(new ArrayBuffer(28));
  view.setUint16(0, 0x0001, true);
  view.setUint16(2, 24, true);
  setUint64(view, 4, uncompressedSize);
  setUint64(view, 12, compressedSize);
  setUint64(view, 20, localHeaderOffset);
  return new Uint8Array(view.buffer);
}

/**
 * Builds a zip archive in memory for tests. With `zip64`, sizes, offsets and
 * counts go through the ZIP64 extra field and end-of-directory record, the
 * way archives over 4 GB store them.
 */
export function buildZip(
  files: readonly ZipFixtureFile[],
  { zip64 = false }: { zip64?: boolean } = {},
): Blob {
  const encoder = new TextEncoder();
  const body: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const method = file.method ?? 8;
    const name = encoder.encode(file.path);
    const raw = encoder.encode(file.content);
    const data = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, method, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    body.push(new Uint8Array(local.buffer), name, data);

    const extra = zip64
      ? zip64Extra(raw.length, data.length, offset)
      : new Uint8Array(0);
    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 45, true);
    header.setUint16(6, 45, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, method, true);
    header.setUint32(20, zip64 ? 0xffffffff : data.length, true);
    header.setUint32(24, zip64 ? 0xffffffff : raw.length, true);
    header.setUint16(28, name.length, true);
    header.setUint16(30, extra.length, true);
    header.setUint32(42, zip64 ? 0xffffffff : offset, true);
    directory.push(new Uint8Array(header.buffer), name, extra);

    offset += 30 + name.length + data.length;
  }

  const directoryOffset = offset;
  const directorySize = directory.reduce((size, part) => size + part.length, 0);
  const tail: Uint8Array[] = [];
  if (zip64) {
    const record = new DataView(new ArrayBuffer(56));
    record.setUint32(0, 0x06064b50, true);
    setUint64(record, 4, 44);
    record.setUint16(12, 45, true);
    record.setUint16(14, 45, true);
    setUint64(record, 24, files.length);
    setUint64(record, 32, files.length);
    setUint64(record, 40, directorySize);
    setUint64(record, 48, directoryOffset);
    const locator = new DataView(new ArrayBuffer(20));
    locator.setUint32(0, 0x07064b50, true);
    setUint64(locator, 8, directoryOffset + directorySize);
    locator.setUint32(16, 1, true);
    tail.push(new Uint8Array(record.buffer), new Uint8Array(locator.buffer));
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, zip64 ? 0xffff : files.length, true);
  end.setUint16(10, zip64 ? 0xffff : files.length, true);
  end.setUint32(12, zip64 ? 0xffffffff : directorySize, true);
  end.setUint32(16, zip64 ? 0xffffffff : directoryOffset, true);
  tail.push(new Uint8Array(end.buffer));

  return new Blob([...body, ...directory, ...tail] as BlobPart[]);
}

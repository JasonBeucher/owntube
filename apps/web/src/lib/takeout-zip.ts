/**
 * Reads files out of a .zip archive held in a Blob without loading all of it:
 * a Takeout archive weighs gigabytes when uploaded videos are included, while
 * the files the import needs weigh a few megabytes. Only the central
 * directory and the entries asked for are read.
 */

export type ZipEntry = {
  path: string;
  /** 0 = stored, 8 = deflate; anything else can't be read. */
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  encrypted: boolean;
};

export class ZipFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZipFormatError";
  }
}

const END_OF_DIRECTORY_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_END_OF_DIRECTORY_SIGNATURE = 0x06064b50;
const DIRECTORY_HEADER_SIGNATURE = 0x02014b50;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const END_OF_DIRECTORY_SIZE = 22;
const ZIP64_LOCATOR_SIZE = 20;
const ZIP64_END_OF_DIRECTORY_SIZE = 56;
const DIRECTORY_HEADER_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
const MAX_COMMENT_SIZE = 0xffff;
const ZIP64_EXTRA_FIELD_ID = 0x0001;
const UINT16_SENTINEL = 0xffff;
const UINT32_SENTINEL = 0xffffffff;

async function readView(
  blob: Blob,
  start: number,
  end: number,
): Promise<DataView> {
  if (start < 0 || end > blob.size || end < start) {
    throw new ZipFormatError("The archive is truncated.");
  }
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

function readUint64(view: DataView, offset: number): number {
  const low = view.getUint32(offset, true);
  const high = view.getUint32(offset + 4, true);
  return high * 0x1_0000_0000 + low;
}

type DirectoryLocation = { count: number; offset: number; size: number };

async function locateDirectory(blob: Blob): Promise<DirectoryLocation> {
  const tailStart = Math.max(
    0,
    blob.size - END_OF_DIRECTORY_SIZE - MAX_COMMENT_SIZE,
  );
  const tail = await readView(blob, tailStart, blob.size);
  let end = -1;
  for (let at = tail.byteLength - END_OF_DIRECTORY_SIZE; at >= 0; at--) {
    if (tail.getUint32(at, true) === END_OF_DIRECTORY_SIGNATURE) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new ZipFormatError("This isn't a zip archive.");

  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const offset = tail.getUint32(end + 16, true);
  if (
    count !== UINT16_SENTINEL &&
    size !== UINT32_SENTINEL &&
    offset !== UINT32_SENTINEL
  ) {
    return { count, offset, size };
  }

  // Archives over 4 GB keep the real values in a ZIP64 record, found through
  // the locator that sits right before the end-of-directory record.
  const endPosition = tailStart + end;
  const locator = await readView(
    blob,
    endPosition - ZIP64_LOCATOR_SIZE,
    endPosition,
  );
  if (locator.getUint32(0, true) !== ZIP64_LOCATOR_SIGNATURE) {
    throw new ZipFormatError("The archive's ZIP64 locator is missing.");
  }
  const recordOffset = readUint64(locator, 8);
  const record = await readView(
    blob,
    recordOffset,
    recordOffset + ZIP64_END_OF_DIRECTORY_SIZE,
  );
  if (record.getUint32(0, true) !== ZIP64_END_OF_DIRECTORY_SIGNATURE) {
    throw new ZipFormatError("The archive's ZIP64 record is damaged.");
  }
  return {
    count: readUint64(record, 32),
    size: readUint64(record, 40),
    offset: readUint64(record, 48),
  };
}

/** The files and folders an archive holds, as its central directory lists them. */
export async function listZipEntries(blob: Blob): Promise<ZipEntry[]> {
  const location = await locateDirectory(blob);
  const directory = await readView(
    blob,
    location.offset,
    location.offset + location.size,
  );
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let index = 0; index < location.count; index++) {
    if (
      at + DIRECTORY_HEADER_SIZE > directory.byteLength ||
      directory.getUint32(at, true) !== DIRECTORY_HEADER_SIGNATURE
    ) {
      throw new ZipFormatError("The archive's file list is damaged.");
    }
    const flags = directory.getUint16(at + 8, true);
    const method = directory.getUint16(at + 10, true);
    let compressedSize = directory.getUint32(at + 20, true);
    let uncompressedSize = directory.getUint32(at + 24, true);
    const nameLength = directory.getUint16(at + 28, true);
    const extraLength = directory.getUint16(at + 30, true);
    const commentLength = directory.getUint16(at + 32, true);
    let localHeaderOffset = directory.getUint32(at + 42, true);

    const nameStart = at + DIRECTORY_HEADER_SIZE;
    const extraStart = nameStart + nameLength;
    const extraEnd = extraStart + extraLength;
    if (extraEnd + commentLength > directory.byteLength) {
      throw new ZipFormatError("The archive's file list is damaged.");
    }
    const path = decoder.decode(
      new Uint8Array(
        directory.buffer,
        directory.byteOffset + nameStart,
        nameLength,
      ),
    );

    // A ZIP64 extra field carries, in this order, only the sizes and offset
    // whose header value is the 0xFFFFFFFF sentinel.
    let field = extraStart;
    while (field + 4 <= extraEnd) {
      const id = directory.getUint16(field, true);
      const fieldSize = directory.getUint16(field + 2, true);
      if (id === ZIP64_EXTRA_FIELD_ID) {
        let value = field + 4;
        if (uncompressedSize === UINT32_SENTINEL) {
          uncompressedSize = readUint64(directory, value);
          value += 8;
        }
        if (compressedSize === UINT32_SENTINEL) {
          compressedSize = readUint64(directory, value);
          value += 8;
        }
        if (localHeaderOffset === UINT32_SENTINEL) {
          localHeaderOffset = readUint64(directory, value);
        }
      }
      field += 4 + fieldSize;
    }

    entries.push({
      path,
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      encrypted: (flags & 0x1) !== 0,
    });
    at = extraEnd + commentLength;
  }
  return entries;
}

/** One file of the archive, decoded as UTF-8 text. */
export async function readZipEntryText(
  blob: Blob,
  entry: ZipEntry,
): Promise<string> {
  if (entry.encrypted) {
    throw new ZipFormatError(`${entry.path} is encrypted.`);
  }
  const header = await readView(
    blob,
    entry.localHeaderOffset,
    entry.localHeaderOffset + LOCAL_HEADER_SIZE,
  );
  if (header.getUint32(0, true) !== LOCAL_HEADER_SIGNATURE) {
    throw new ZipFormatError(`${entry.path} is damaged.`);
  }
  // The local header may carry a different extra field than the directory.
  const dataStart =
    entry.localHeaderOffset +
    LOCAL_HEADER_SIZE +
    header.getUint16(26, true) +
    header.getUint16(28, true);
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > blob.size) {
    throw new ZipFormatError("The archive is truncated.");
  }
  const data = blob.slice(dataStart, dataEnd);
  if (entry.method === 0) return data.text();
  if (entry.method === 8) {
    const inflated = data
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(inflated).text();
  }
  throw new ZipFormatError(
    `${entry.path} uses a compression this browser can't read.`,
  );
}

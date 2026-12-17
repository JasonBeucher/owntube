/** One fragment of a fragmented MP4 file, as its `sidx` index lists it. */
export type FileFragment = {
  /** Position of the fragment in the file. */
  offset: number;
  size: number;
  durationSeconds: number;
};

const SIDX = 0x73696478;
/** Bytes of a reference: type and size, duration, access point. */
const REFERENCE_BYTES = 12;

/**
 * Reads the segment index (`sidx`, ISO/IEC 14496-12) of a fragmented MP4 file:
 * where each fragment sits and how long it lasts. `box` holds the index box,
 * found at `boxOffset` in the file. Null when it is not a flat index of media
 * fragments.
 */
export function parseSidx(
  box: Uint8Array,
  boxOffset: number,
): FileFragment[] | null {
  const view = new DataView(box.buffer, box.byteOffset, box.byteLength);
  if (view.byteLength < 32) return null;
  const boxSize = view.getUint32(0);
  if (view.getUint32(4) !== SIDX || boxSize > view.byteLength) return null;

  const version = view.getUint8(8);
  const timescale = view.getUint32(16);
  if (timescale === 0) return null;
  let position = 20;
  let firstOffset: number;
  if (version === 0) {
    firstOffset = view.getUint32(position + 4);
    position += 8;
  } else {
    if (boxSize < position + 16) return null;
    firstOffset = Number(view.getBigUint64(position + 8));
    position += 16;
  }
  if (boxSize < position + 4) return null;
  const count = view.getUint16(position + 2);
  position += 4;
  if (count === 0 || boxSize < position + count * REFERENCE_BYTES) return null;

  const fragments: FileFragment[] = [];
  let offset = boxOffset + boxSize + firstOffset;
  for (let index = 0; index < count; index += 1) {
    const typeAndSize = view.getUint32(position);
    // The top bit marks a reference to another index, not to media.
    if (typeAndSize >>> 31 !== 0) return null;
    const size = typeAndSize & 0x7fffffff;
    const duration = view.getUint32(position + 4);
    if (size === 0 || duration === 0) return null;
    fragments.push({ offset, size, durationSeconds: duration / timescale });
    offset += size;
    position += REFERENCE_BYTES;
  }
  if (!Number.isSafeInteger(offset)) return null;
  return fragments;
}

import { describe, expect, it } from "vitest";
import { parseSidx } from "@/lib/sidx";

function sidx(options: {
  version?: 0 | 1;
  timescale?: number;
  firstOffset?: number;
  references: { size: number; duration: number; toIndex?: boolean }[];
  type?: string;
}): Uint8Array {
  const version = options.version ?? 0;
  const head = version === 0 ? 20 + 8 : 20 + 16;
  const size = head + 4 + options.references.length * 12;
  const view = new DataView(new ArrayBuffer(size));
  view.setUint32(0, size);
  for (const [index, letter] of [...(options.type ?? "sidx")].entries()) {
    view.setUint8(4 + index, letter.charCodeAt(0));
  }
  view.setUint8(8, version);
  view.setUint32(12, 1);
  view.setUint32(16, options.timescale ?? 1000);
  let position = 20;
  if (version === 0) {
    view.setUint32(position + 4, options.firstOffset ?? 0);
    position += 8;
  } else {
    view.setBigUint64(position + 8, BigInt(options.firstOffset ?? 0));
    position += 16;
  }
  view.setUint16(position + 2, options.references.length);
  position += 4;
  for (const reference of options.references) {
    view.setUint32(
      position,
      (reference.toIndex ? 0x80000000 : 0) + reference.size,
    );
    view.setUint32(position + 4, reference.duration);
    view.setUint32(position + 8, 0x90000000);
    position += 12;
  }
  return new Uint8Array(view.buffer);
}

describe("parseSidx", () => {
  it("places each fragment after the index box", () => {
    const box = sidx({
      timescale: 15360,
      references: [
        { size: 883339, duration: 56320 },
        { size: 974118, duration: 80896 },
      ],
    });
    expect(box.byteLength).toBe(56);
    const fragments = parseSidx(box, 740);
    expect(fragments).toEqual([
      { offset: 796, size: 883339, durationSeconds: 56320 / 15360 },
      { offset: 884135, size: 974118, durationSeconds: 80896 / 15360 },
    ]);
  });

  it("reads the 64-bit layout and the gap before the first fragment", () => {
    const box = sidx({
      version: 1,
      firstOffset: 100,
      references: [{ size: 500, duration: 2000 }],
    });
    expect(parseSidx(box, 0)).toEqual([
      { offset: box.byteLength + 100, size: 500, durationSeconds: 2 },
    ]);
  });

  it("ignores bytes that follow the box", () => {
    const box = sidx({ references: [{ size: 500, duration: 2000 }] });
    const padded = new Uint8Array(box.byteLength + 40);
    padded.set(box);
    expect(parseSidx(padded, 10)).toEqual([
      { offset: 10 + box.byteLength, size: 500, durationSeconds: 2 },
    ]);
  });

  it("reads a view into a larger buffer", () => {
    const box = sidx({ references: [{ size: 500, duration: 2000 }] });
    const holder = new Uint8Array(box.byteLength + 7);
    holder.set(box, 7);
    expect(parseSidx(holder.subarray(7), 0)?.[0]?.size).toBe(500);
  });

  it("refuses what is not a flat index of media fragments", () => {
    const reference = { size: 500, duration: 2000 };
    expect(parseSidx(new Uint8Array(8), 0)).toBeNull();
    expect(
      parseSidx(sidx({ type: "moof", references: [reference] }), 0),
    ).toBeNull();
    expect(parseSidx(sidx({ references: [] }), 0)).toBeNull();
    expect(
      parseSidx(sidx({ timescale: 0, references: [reference] }), 0),
    ).toBeNull();
    expect(
      parseSidx(sidx({ references: [{ ...reference, toIndex: true }] }), 0),
    ).toBeNull();
    expect(
      parseSidx(sidx({ references: [reference] }).subarray(0, 36), 0),
    ).toBeNull();
  });
});

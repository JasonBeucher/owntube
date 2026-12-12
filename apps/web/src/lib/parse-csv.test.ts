import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/parse-csv";

describe("parseCsv", () => {
  it("splits rows and cells, dropping blank lines and the BOM", () => {
    expect(parseCsv("﻿a,b\r\n\r\nc,d\n\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("keeps commas, line breaks and doubled quotes inside quoted cells", () => {
    expect(parseCsv('id,"Hello, ""you""\nthere",x')).toEqual([
      ["id", 'Hello, "you"\nthere', "x"],
    ]);
  });

  it("keeps empty cells", () => {
    expect(parseCsv("a,,c\n,")).toEqual([
      ["a", "", "c"],
      ["", ""],
    ]);
  });
});

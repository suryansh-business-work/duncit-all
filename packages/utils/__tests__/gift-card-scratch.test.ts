import { describe, expect, it } from "vitest";
import {
  isScratchDone,
  scratchCellAt,
  SCRATCH_CELLS,
  SCRATCH_COLUMNS,
  SCRATCH_ROWS,
  SCRATCH_FOIL,
  giftCardValidityMonths,
} from "../src";

describe("scratchCellAt", () => {
  it("numbers the tiles row by row from the top left", () => {
    expect(scratchCellAt(0, 0, 240, 48)).toBe(0);
    expect(scratchCellAt(239.9, 0, 240, 48)).toBe(SCRATCH_COLUMNS - 1);
    expect(scratchCellAt(0, 16, 240, 48)).toBe(SCRATCH_COLUMNS);
    expect(scratchCellAt(239.9, 47.9, 240, 48)).toBe(SCRATCH_CELLS - 1);
    expect(SCRATCH_CELLS).toBe(SCRATCH_COLUMNS * SCRATCH_ROWS);
  });

  it("answers nothing outside the panel or before it has a size", () => {
    for (const [x, y] of [
      [-1, 5],
      [5, -1],
      [240, 5],
      [5, 48],
    ]) {
      expect(scratchCellAt(x, y, 240, 48)).toBeNull();
    }
    expect(scratchCellAt(5, 5, 0, 48)).toBeNull();
    expect(scratchCellAt(5, 5, 240, 0)).toBeNull();
  });
});

describe("isScratchDone", () => {
  it("lets the rest fall once 45% of the foil is gone", () => {
    const needed = Math.ceil(SCRATCH_CELLS * 0.45);
    expect(isScratchDone(needed - 1)).toBe(false);
    expect(isScratchDone(needed)).toBe(true);
  });
});

describe("the foil and the validity line", () => {
  it("gives the foil a colour for every stop", () => {
    expect(SCRATCH_FOIL.colors).toHaveLength(SCRATCH_FOIL.stops.length);
    expect(SCRATCH_FOIL.stops.at(-1)).toBe(1);
  });

  it("reads the months a card was issued for from its two dates", () => {
    expect(
      giftCardValidityMonths(
        "2026-10-29T10:00:00.000Z",
        "2027-10-29T10:00:00.000Z",
      ),
    ).toBe(12);
    expect(
      giftCardValidityMonths(
        "2027-01-01T00:00:00.000Z",
        "2027-07-01T00:00:00.000Z",
      ),
    ).toBe(6);
  });

  it("says nothing when the dates are unreadable or already closed", () => {
    expect(
      giftCardValidityMonths("", "2027-10-29T10:00:00.000Z"),
    ).toBeUndefined();
    expect(
      giftCardValidityMonths(
        "2027-01-01T00:00:00.000Z",
        "2027-01-02T00:00:00.000Z",
      ),
    ).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { hungarian, linearAssignment } from '../src/assignment';
import { itemAt } from '../src/indexed';

/** Every permutation's total, for checking the optimum by brute force. */
function bruteForceMin(cost: number[][]): number {
  const n = cost.length;
  const permute = (row: number, used: boolean[]): number => {
    if (row === n) return 0;
    let best = Infinity;
    for (let c = 0; c < n; c++) {
      if (used[c]) continue;
      used[c] = true;
      best = Math.min(best, itemAt(itemAt(cost, row), c) + permute(row + 1, used));
      used[c] = false;
    }
    return best;
  };
  return permute(0, new Array<boolean>(n).fill(false));
}

describe('hungarian', () => {
  it('finds the optimum a greedy pick misses', () => {
    // Greedy takes (0,0)=1 and is left with (1,1)=4: total 5. The optimum is 2 + 2.
    expect(hungarian([
      [1, 2],
      [2, 4],
    ])).toEqual([1, 0]);
  });

  it('matches a brute-force search on fixed matrices', () => {
    const matrices = [
      [
        [4, 1, 3],
        [2, 0, 5],
        [3, 2, 2],
      ],
      [
        [0.9, 0.1, 0.5, 0.7],
        [0.2, 0.8, 0.6, 0.3],
        [0.4, 0.4, 0.1, 0.9],
        [0.6, 0.3, 0.8, 0.05],
      ],
    ];
    for (const cost of matrices) {
      const rowToCol = hungarian(cost);
      expect(new Set(rowToCol).size).toBe(cost.length);
      const total = rowToCol.reduce((sum, c, r) => sum + itemAt(itemAt(cost, r), c), 0);
      expect(total).toBeCloseTo(bruteForceMin(cost), 12);
    }
  });

  it('returns nothing for an empty matrix', () => {
    expect(hungarian([])).toEqual([]);
  });
});

describe('linearAssignment', () => {
  it('pairs rows and columns at minimum total cost', () => {
    const result = linearAssignment(
      [
        [0.1, 0.9],
        [0.8, 0.2],
      ],
      2,
      0.8
    );
    expect(result).toEqual({ matches: [[0, 0], [1, 1]], unmatchedRows: [], unmatchedCols: [] });
  });

  it('leaves a pair unmatched when its cost is over the limit', () => {
    const result = linearAssignment(
      [
        [0.1, 0.95],
        [0.97, 0.99],
      ],
      2,
      0.8
    );
    expect(result).toEqual({ matches: [[0, 0]], unmatchedRows: [1], unmatchedCols: [1] });
  });

  it('handles more tracks than detections and the reverse', () => {
    expect(linearAssignment([[0.3], [0.1], [0.5]], 1, 0.8)).toEqual({ matches: [[1, 0]], unmatchedRows: [0, 2], unmatchedCols: [] });
    expect(linearAssignment([[0.6, 0.2, 0.4]], 3, 0.8)).toEqual({ matches: [[0, 1]], unmatchedRows: [], unmatchedCols: [0, 2] });
  });

  it('returns everything unmatched when one side is empty', () => {
    expect(linearAssignment([], 2, 0.8)).toEqual({ matches: [], unmatchedRows: [], unmatchedCols: [0, 1] });
    expect(linearAssignment([[], []], 0, 0.8)).toEqual({ matches: [], unmatchedRows: [0, 1], unmatchedCols: [] });
  });
});

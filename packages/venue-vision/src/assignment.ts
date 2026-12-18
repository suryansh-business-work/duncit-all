/**
 * Minimum-cost assignment for the tracker's association steps.
 *
 * ByteTrack calls `lap.lapjv(cost, extend_cost=True, cost_limit=thresh)`.
 * This is the same optimum computed with the Hungarian algorithm (Kuhn–Munkres
 * with potentials, O(n³)) on the same extended square matrix:
 *
 *   [ cost (R×C)      limit/2 (R×R) ]
 *   [ limit/2 (C×C)   0       (C×R) ]
 *
 * Leaving a row AND a column unmatched costs limit/2 + limit/2 = limit, so a
 * real pair is only ever chosen when its cost is at most `limit` — the
 * cost_limit semantics, with no greedy shortcut that could steal a better
 * match from a neighbour. A venue frame holds tens of people at most, so n³
 * stays far inside a frame budget.
 */

import { itemAt } from './indexed';

/** Minimum Dijkstra step over the columns not yet in the alternating tree. */
function relaxColumns(cost: number[][], row: number, j0: number, s: HungarianScratch): number {
  'worklet';
  const n = cost.length;
  let delta = Infinity;
  let next = 0;
  for (let j = 1; j <= n; j++) {
    if (s.used[j]) continue;
    const reduced = itemAt(itemAt(cost, row - 1), j - 1) - itemAt(s.u, row) - itemAt(s.v, j);
    if (reduced < itemAt(s.minv, j)) {
      s.minv[j] = reduced;
      s.way[j] = j0;
    }
    if (itemAt(s.minv, j) < delta) {
      delta = itemAt(s.minv, j);
      next = j;
    }
  }
  for (let j = 0; j <= n; j++) {
    if (s.used[j]) {
      const row = itemAt(s.p, j);
      s.u[row] = itemAt(s.u, row) + delta;
      s.v[j] = itemAt(s.v, j) - delta;
    } else {
      s.minv[j] = itemAt(s.minv, j) - delta;
    }
  }
  return next;
}

interface HungarianScratch {
  u: number[];
  v: number[];
  p: number[];
  way: number[];
  minv: number[];
  used: boolean[];
}

/** Adds row `i` to the matching along one shortest augmenting path. */
function augmentRow(cost: number[][], i: number, s: HungarianScratch): void {
  'worklet';
  const n = cost.length;
  s.p[0] = i;
  s.minv = new Array<number>(n + 1).fill(Infinity);
  s.used = new Array<boolean>(n + 1).fill(false);
  let j0 = 0;
  do {
    s.used[j0] = true;
    j0 = relaxColumns(cost, itemAt(s.p, j0), j0, s);
  } while (itemAt(s.p, j0) !== 0);
  do {
    const prev = itemAt(s.way, j0);
    s.p[j0] = itemAt(s.p, prev);
    j0 = prev;
  } while (j0 !== 0);
}

/**
 * Optimal assignment of a SQUARE cost matrix: result[row] = column.
 * An empty matrix gives an empty result.
 */
export function hungarian(cost: number[][]): number[] {
  'worklet';
  const n = cost.length;
  const zeros = () => new Array<number>(n + 1).fill(0);
  const s: HungarianScratch = { u: zeros(), v: zeros(), p: zeros(), way: zeros(), minv: [], used: [] };
  for (let i = 1; i <= n; i++) augmentRow(cost, i, s);
  const rowToCol = new Array<number>(n).fill(-1);
  for (let j = 1; j <= n; j++) rowToCol[itemAt(s.p, j) - 1] = j - 1;
  return rowToCol;
}

export interface AssignmentResult {
  /** [row, column] pairs. */
  matches: Array<[number, number]>;
  unmatchedRows: number[];
  unmatchedCols: number[];
}

/**
 * Rows × columns cost matrix → the minimum-cost matching that never pairs a
 * row and column costing more than `limit` (see the module comment).
 */
export function linearAssignment(cost: number[][], cols: number, limit: number): AssignmentResult {
  'worklet';
  const rows = cost.length;
  const n = rows + cols;
  const extended: number[][] = [];
  for (let i = 0; i < n; i++) {
    const line = new Array<number>(n).fill(i < rows ? limit / 2 : 0);
    for (let j = 0; j < cols; j++) line[j] = i < rows ? itemAt(itemAt(cost, i), j) : limit / 2;
    extended.push(line);
  }
  const rowToCol = hungarian(extended);
  const matches: Array<[number, number]> = [];
  const colTaken = new Array<boolean>(cols).fill(false);
  const unmatchedRows: number[] = [];
  for (let i = 0; i < rows; i++) {
    const j = itemAt(rowToCol, i);
    if (j < cols) {
      matches.push([i, j]);
      colTaken[j] = true;
    } else {
      unmatchedRows.push(i);
    }
  }
  const unmatchedCols = colTaken.map((taken, j) => (taken ? -1 : j)).filter((j) => j >= 0);
  return { matches, unmatchedRows, unmatchedCols };
}

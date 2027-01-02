/**
 * Column values for the POS tables, whose rows are already in hand: what a cell
 * shows is also what `clientTableFetch` sorts and filters on.
 */
import { showPaise } from './money';

/** A text column whose word the row does not hold: shown, sorted and filtered as that word. */
export const asShown = <T>(word: (row: T) => string) => ({ valueGetter: word, sortValue: word });

/**
 * A money column over paise: shows the amount (`none` while there is no figure)
 * and sorts and filters it in rupees. A missing figure sorts first.
 */
export const moneyValues = <T>(paiseOf: (row: T) => number | null, symbol: string, none = '') => ({
  valueGetter: (row: T) => {
    const paise = paiseOf(row);
    return paise === null ? none : showPaise(paise, symbol);
  },
  sortValue: (row: T) => {
    const paise = paiseOf(row);
    return paise === null ? null : paise / 100;
  },
});

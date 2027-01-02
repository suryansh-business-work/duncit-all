import { onPhone } from '../common/phone';
import { FIGURE_CLASS } from '../insights/Figure';

/** The app's plain figure: no tile, only the words. Doubled so it beats the tile's own class. */
const FIGURE = `&& > .${FIGURE_CLASS}`;
const PLAIN = { p: 0, minWidth: 0, flex: 1, bgcolor: 'transparent' };
/** The number first, its name under it. */
const NUMBER_FIRST = { display: 'flex', flexDirection: 'column-reverse' } as const;

/** Sales today on a phone: the amount large on its own line, orders and average side by side under it. */
export const salesFiguresSx = onPhone({
  rowGap: 2,
  [FIGURE]: PLAIN,
  [`${FIGURE}:first-of-type`]: { ...NUMBER_FIRST, flexBasis: '100%' },
});

/** "Right now" on a phone: three centred numbers in a row. */
export const liveFiguresSx = onPhone({ [FIGURE]: { ...PLAIN, ...NUMBER_FIRST, alignItems: 'center', textAlign: 'center' } });

/** A good day against yesterday reads in green. */
export const trendSx = (change: number | null | undefined) => onPhone(typeof change === 'number' && change > 0 ? { color: 'success.main', fontWeight: 700 } : {});

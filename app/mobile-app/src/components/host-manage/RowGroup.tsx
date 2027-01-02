import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  type ReactNode,
} from 'react';
import { YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { RiseItem } from '@/animations/RiseItem';

/** True for anything rendered inside a RowGroup — a row there drops its own
 * surface, because the group already draws the card and the dividers. */
const InRowGroupContext = createContext(false);

/** Whether the calling row sits inside a RowGroup card. */
export function useInRowGroup(): boolean {
  return useContext(InRowGroupContext);
}

interface Props {
  children: ReactNode;
  /** For a card that must stand out, e.g. the drafts about to be deleted. */
  borderColor?: string;
  testID?: string;
  /** The rows rise in turn on entry (mWeb's RowGroup does by default). */
  rise?: boolean;
  /** The whole card's turn, where a list is one card per entry. */
  place?: number;
  /** Rows on the surface they already sit on (a sheet): no card, no hairlines. */
  bare?: boolean;
}

/**
 * One card of list rows with hairline dividers inset 16 between them — the calm
 * list group, instead of a stack of one-card-per-row boxes. Conditional rows
 * are fine: only the rows actually rendered are counted. mWeb twin:
 * host-manage-page/RowGroup.
 */
export function RowGroup({ children, borderColor, testID, rise, place, bare }: Readonly<Props>) {
  if (bare) {
    return (
      <InRowGroupContext.Provider value>
        <YStack testID={testID}>{children}</YStack>
      </InRowGroupContext.Provider>
    );
  }
  const rows = Children.toArray(children).filter(isValidElement);
  const card = (
    <InRowGroupContext.Provider value>
      <SurfaceCard
        testID={testID}
        padding={0}
        overflow="hidden"
        borderColor={borderColor ?? '$cardBorder'}
      >
        {rows.map((row, index) => (
          <Fragment key={row.key}>
            {index > 0 ? (
              <YStack height={1} marginHorizontal={16} backgroundColor="$borderColor" />
            ) : null}
            {rise ? <RiseItem index={index}>{row}</RiseItem> : row}
          </Fragment>
        ))}
      </SurfaceCard>
    </InRowGroupContext.Provider>
  );
  return place === undefined ? card : <RiseItem index={place}>{card}</RiseItem>;
}

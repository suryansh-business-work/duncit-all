import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { XStack, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import { keyed } from './keyed';
import type { TableCell } from './richTextBlocks';

/** One column's width; a table wider than the screen scrolls sideways in its own box. */
const COLUMN_WIDTH = 132;

interface Props {
  rows: readonly (readonly TableCell[])[];
  renderCell: (cell: TableCell) => ReactNode;
}

/** A rich-text table: bordered cells, header cells on the soft wash. */
export function RichTextTable({ rows, renderCell }: Readonly<Props>) {
  return (
    <ScrollView horizontal nestedScrollEnabled>
      <YStack
        borderWidth={1}
        borderColor="$borderColor"
        borderRadius={RADII.sm}
        overflow="hidden"
        testID="rich-text-table"
      >
        {keyed(rows).map(({ key: rowKey, item: cells }) => (
          <XStack key={rowKey}>
            {keyed(cells).map(({ key, item: cell }) => (
              <YStack
                key={key}
                width={COLUMN_WIDTH * cell.colSpan}
                padding="$2"
                gap="$1"
                borderWidth={1}
                borderColor="$borderColor"
                backgroundColor={cell.header ? '$soft' : '$surface'}
              >
                {renderCell(cell)}
              </YStack>
            ))}
          </XStack>
        ))}
      </YStack>
    </ScrollView>
  );
}

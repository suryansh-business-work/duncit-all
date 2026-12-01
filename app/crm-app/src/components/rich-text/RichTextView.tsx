import { useMemo } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import { keyed } from './keyed';
import { parseRichText, type RichBlock } from './richTextBlocks';
import { RichTextImage } from './RichTextImage';
import { CODE_STYLE, RichTextRuns } from './RichTextRuns';
import { RichTextTable } from './RichTextTable';

interface BlocksProps {
  blocks: readonly RichBlock[];
  interactive: boolean;
  /** Inside a quote, words are muted. */
  quoted?: boolean;
  /** Inside a header cell, words are bold. */
  bold?: boolean;
}

const headingSize = (level: number) => (level <= 2 ? '$6' : '$5');

function List({
  block,
  ...rest
}: Readonly<Omit<BlocksProps, 'blocks'> & { block: Extract<RichBlock, { kind: 'list' }> }>) {
  return (
    <YStack gap="$1" role="list">
      {keyed(block.items).map(({ key, place, item }) => (
        <XStack key={key} gap="$2" role="listitem">
          <Text color="$muted">{block.ordered ? `${block.start + place}.` : '•'}</Text>
          <YStack flex={1} gap="$1">
            <Blocks blocks={item} {...rest} />
          </YStack>
        </XStack>
      ))}
    </YStack>
  );
}

function Block({ block, ...rest }: Readonly<Omit<BlocksProps, 'blocks'> & { block: RichBlock }>) {
  const line = {
    interactive: rest.interactive,
    ink: rest.quoted ? '$muted' : '$color',
    bold: rest.bold,
  } as const;
  switch (block.kind) {
    case 'paragraph':
      return <RichTextRuns runs={block.runs} {...line} />;
    case 'heading':
      return <RichTextRuns runs={block.runs} headingSize={headingSize(block.level)} {...line} />;
    case 'list':
      return <List block={block} {...rest} />;
    case 'quote':
      return (
        <YStack borderLeftWidth={3} borderColor="$borderColor" paddingLeft="$3" gap="$2">
          <Blocks blocks={block.blocks} {...rest} quoted />
        </YStack>
      );
    case 'code':
      return (
        <YStack backgroundColor="$soft" borderRadius={RADII.sm} padding="$2">
          <Text style={CODE_STYLE} selectable={rest.interactive}>
            {block.text}
          </Text>
        </YStack>
      );
    case 'image':
      return <RichTextImage src={block.src} alt={block.alt} />;
    case 'table':
      return (
        <RichTextTable
          rows={block.rows}
          renderCell={(cell) => (
            <Blocks blocks={cell.blocks} {...rest} bold={cell.header || rest.bold} />
          )}
        />
      );
    case 'rule':
      return <YStack height={1} backgroundColor="$borderColor" />;
  }
}

function Blocks({ blocks, ...rest }: Readonly<BlocksProps>) {
  return (
    <>
      {keyed(blocks).map(({ key, item }) => (
        <Block key={key} block={item} {...rest} />
      ))}
    </>
  );
}

interface Props {
  html: string | null | undefined;
  /** Shown when the body holds nothing to draw (a log written before bodies were rich). */
  fallback?: string | null;
  /** Off in a preview that is itself a button: links and selecting are then left to the editor. */
  interactive?: boolean;
  testID?: string;
}

/**
 * A stored rich body as the portal shows it: headings, lists, quotes, links,
 * pictures, tables and mentions. Drawn with the app's own text, so a list of
 * logs costs no web views and nothing in a body can run.
 */
export function RichTextView({ html, fallback, interactive = true, testID }: Readonly<Props>) {
  const blocks = useMemo(() => parseRichText(html), [html]);
  if (blocks.length === 0) {
    return fallback ? <Text selectable={interactive}>{fallback}</Text> : null;
  }
  return (
    <YStack gap="$2" testID={testID}>
      <Blocks blocks={blocks} interactive={interactive} />
    </YStack>
  );
}

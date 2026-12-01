import { Linking, Platform } from 'react-native';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { keyed } from './keyed';
import type { TextRun } from './richTextBlocks';

/** The platform's fixed-width font, for code (a system font, not one of the theme's). */
export const CODE_STYLE = { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' };

type Ink = '$color' | '$muted';

interface RunsProps {
  runs: readonly TextRun[];
  /** The colour of the words that are not a link or a mention. */
  ink?: Ink;
  /** A heading's size; also what makes the line a heading for screen readers. */
  headingSize?: '$5' | '$6';
  bold?: boolean;
  /** Links open on a tap; off in a preview that is itself a button. */
  interactive: boolean;
}

const openLink = (href: string) =>
  fireAndForget(Linking.openURL(href), logs.crmApp, 'crm-app/RichTextRuns', 'openLink');

/** Underline, strike-through, both or neither. */
function decorationOf({ underline, strike, href }: TextRun) {
  if ((underline || href) && strike) return 'underline line-through';
  if (underline || href) return 'underline';
  return strike ? 'line-through' : 'none';
}

const inkOf = (run: TextRun, ink: Ink) => (run.href || run.mention ? '$accentText' : ink);

function Run({
  run,
  ink,
  bold,
  interactive,
}: Readonly<Omit<RunsProps, 'runs'> & { run: TextRun }>) {
  const { href } = run;
  const link =
    href && interactive ? ({ role: 'link', onPress: () => openLink(href) } as const) : {};
  return (
    <Text
      {...link}
      color={inkOf(run, ink ?? '$color')}
      fontWeight={bold || run.bold || run.mention ? '700' : '400'}
      fontStyle={run.italic ? 'italic' : 'normal'}
      style={run.code ? CODE_STYLE : undefined}
      textDecorationLine={decorationOf(run)}
      backgroundColor={run.mention ? '$primarySoft' : undefined}
    >
      {run.text}
    </Text>
  );
}

/** One line of rich text with its marks, links and mentions. */
export function RichTextRuns({ runs, ink, headingSize, bold, interactive }: Readonly<RunsProps>) {
  return (
    <Text
      role={headingSize ? 'heading' : undefined}
      selectable={interactive}
      color={ink ?? '$color'}
      fontSize={headingSize}
    >
      {keyed(runs).map(({ key, item }) => (
        <Run
          key={key}
          run={item}
          ink={ink}
          bold={bold ?? Boolean(headingSize)}
          interactive={interactive}
        />
      ))}
    </Text>
  );
}

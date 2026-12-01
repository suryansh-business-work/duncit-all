import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { parseAnswerMarkdown, type MdBlock, type MdSpan } from '@duncit/utils';

import { keyed } from '@/features/agent/keyed';

const open = (href: string) =>
  fireAndForget(Linking.openURL(href), logs.crmApp, 'crm-app/AnswerText', 'openURL');

const textOf = (spans: readonly MdSpan[]): string => spans.map((span) => span.text).join('');

const blockText = (block: MdBlock): string =>
  'items' in block ? block.items.map(textOf).join(' ') : textOf(block.spans);

function Span({ span }: Readonly<{ span: MdSpan }>) {
  const { href } = span;
  return (
    <Text
      color={href ? '$accentText' : '$color'}
      fontWeight={span.bold ? '700' : undefined}
      fontStyle={span.italic ? 'italic' : undefined}
      backgroundColor={span.code ? '$soft' : undefined}
      textDecorationLine={href ? 'underline' : undefined}
      role={href ? 'link' : undefined}
      onPress={href ? () => open(href) : undefined}
    >
      {span.text}
    </Text>
  );
}

function Spans({ spans }: Readonly<{ spans: readonly MdSpan[] }>) {
  return (
    <>
      {keyed(spans, (span) => span.text).map(({ key, item }) => (
        <Span key={key} span={item} />
      ))}
    </>
  );
}

function Block({ block }: Readonly<{ block: MdBlock }>) {
  if (block.type === 'heading' || block.type === 'paragraph') {
    return (
      <Text
        selectable
        fontWeight={block.type === 'heading' ? '700' : undefined}
        role={block.type === 'heading' ? 'heading' : undefined}
      >
        <Spans spans={block.spans} />
      </Text>
    );
  }
  const numberFrom = block.type === 'numbered' ? block.start : null;
  return (
    <YStack gap="$1">
      {keyed(block.items, textOf).map(({ key, item }, index) => (
        <XStack key={key} gap="$2">
          <Text>{numberFrom === null ? '•' : `${numberFrom + index}.`}</Text>
          <Text flex={1} selectable>
            <Spans spans={item} />
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}

/** An assistant's answer from the shared Markdown parse (@duncit/utils): never HTML, links http(s) only. */
export function AnswerText({ text }: Readonly<{ text: string }>) {
  return (
    <YStack gap="$2">
      {keyed(parseAnswerMarkdown(text), blockText).map(({ key, item }) => (
        <Block key={key} block={item} />
      ))}
    </YStack>
  );
}

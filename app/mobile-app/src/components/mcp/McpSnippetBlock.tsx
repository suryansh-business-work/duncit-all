import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Text, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import type { McpSnippet } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

type CopyState = 'idle' | 'copied' | 'failed';

/** One way to connect: whom it is for, the text exactly as it is, and Copy — which says whether it landed. */
export function McpSnippetBlock({
  snippet,
  testID,
}: Readonly<{ snippet: McpSnippet; testID: string }>) {
  const { t } = useTranslation();
  const [state, setState] = useState<CopyState>('idle');
  const label = t(snippet.labelKey);
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(snippet.code);
      setState('copied');
    } catch (error) {
      logs.mobileApp.warn('partnerMcp', 'copy', { error });
      setState('failed');
    }
  };
  return (
    <YStack gap={8} testID={testID}>
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {label}
      </Text>
      <YStack
        backgroundColor="$background"
        borderWidth={1}
        borderColor="$borderColor"
        borderRadius={12}
        padding={12}
      >
        <Text selectable fontSize={13} color="$color">
          {snippet.code}
        </Text>
      </YStack>
      <DuncitButton
        testID={`${testID}-copy`}
        variant="outline"
        label={t('partners.mcp.copy', { vars: { name: label } })}
        onPress={() => fireAndForget(copy())}
      />
      {state === 'idle' ? null : (
        <Text
          role={state === 'failed' ? 'alert' : 'status'}
          fontSize={13}
          color={state === 'failed' ? '$danger' : '$muted'}
        >
          {t(state === 'failed' ? 'partners.mcp.copyFailed' : 'partners.mcp.copied')}
        </Text>
      )}
    </YStack>
  );
}

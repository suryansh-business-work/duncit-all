import { useMemo, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { formatTime } from '@duncit/datetime';
import { Input, Text, XStack, YStack, useTheme } from 'tamagui';
import { crmFilterSegments } from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import type { TranscriptLine } from '@/features/calls/callLine';
import { useTranslation } from '@/hooks/useTranslation';

/** The transcript scrolls in its own space, as in the portal, so the controls stay on screen. */
const LIST_MAX_HEIGHT = 320;

interface Props {
  segments: TranscriptLine[];
  /** Live transcription is on in the Tech portal. */
  enabled: boolean;
}

/** One line: who said it, when, and what. */
function Line({ line }: Readonly<{ line: TranscriptLine }>) {
  const { t } = useTranslation();
  const agent = line.speaker === 'AGENT';
  return (
    <YStack gap="$1">
      <XStack gap="$2" alignItems="center">
        <ToneChip
          label={agent ? t('crm.call.speakerAgent') : t('crm.call.speakerLead')}
          tone={agent ? 'info' : 'default'}
        />
        {line.at ? (
          <Text color="$muted" fontSize="$1">
            {formatTime(new Date(line.at))}
          </Text>
        ) : null}
      </XStack>
      <Text>{line.text}</Text>
    </YStack>
  );
}

/**
 * The call as it is spoken — who said it (you or the contact), when and what,
 * with a search box. New lines are announced politely, and the list follows
 * the newest one unless the agent is searching, as on the portal.
 */
export function CallTranscript({ segments, enabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const list = useRef<ScrollView>(null);
  const [query, setQuery] = useState('');
  const shown = useMemo(() => crmFilterSegments(segments, query), [segments, query]);
  const followNewest = () => {
    if (!query) list.current?.scrollToEnd({ animated: true });
  };

  let empty: string | null = null;
  if (!enabled && segments.length === 0) empty = t('crm.call.transcriptOff');
  else if (segments.length === 0) empty = t('crm.call.transcriptEmpty');
  else if (shown.length === 0)
    empty = t('crm.call.transcriptNoMatch', { vars: { query: query.trim() } });

  return (
    <YStack gap="$2">
      <XStack alignItems="center" gap="$2">
        <MaterialIcons
          name="subtitles"
          size={18}
          color={theme.accentText?.val}
          accessibilityElementsHidden
        />
        <Text fontWeight="700" role="heading">
          {t('crm.call.transcriptTitle')}
        </Text>
      </XStack>
      {segments.length > 0 ? (
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={t('crm.call.transcriptSearch')}
          aria-label={t('crm.call.transcriptSearch')}
          placeholderTextColor="$muted"
          borderColor="$inputBorder"
          testID="transcript-search"
        />
      ) : null}
      <ScrollView
        ref={list}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight: LIST_MAX_HEIGHT }}
        onContentSizeChange={followNewest}
        testID="call-transcript-list"
      >
        <YStack gap="$2" aria-live="polite" testID="call-transcript">
          {empty ? (
            <Text color="$muted">{empty}</Text>
          ) : (
            shown.map((line) => <Line key={`${line.speaker}-${line.seq}`} line={line} />)
          )}
        </YStack>
      </ScrollView>
    </YStack>
  );
}

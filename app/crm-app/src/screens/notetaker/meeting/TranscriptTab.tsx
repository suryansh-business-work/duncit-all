import { useEffect, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { formatCallDuration } from '@/features/calls/duration';
import { CrmAppNotetakerTranscriptDocument } from '@/graphql/notetaker';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { SEARCH_DEBOUNCE_MS } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  id: string;
  ready: boolean;
}

function TranscriptLines({ id, search }: Readonly<{ id: string; search: string }>) {
  const { t } = useTranslation();
  const query = useGqlQuery(
    CrmAppNotetakerTranscriptDocument,
    { id, search: search || null },
    { fallbackError: t('notetaker.common.loadFailed') },
  );
  const lines = query.data?.notetakerTranscript;
  if (!lines) {
    return (
      <StateView
        inline
        loading={query.loading}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (lines.length === 0) return <StateView inline empty={t('notetaker.transcript.empty')} />;
  return (
    <YStack gap="$2" testID="transcript-lines">
      {lines.map((line, index) => (
        <XStack key={`${line.start_ms}-${index}`} gap="$2" alignItems="flex-start">
          <Text color="$muted" fontSize="$2" minWidth={48}>
            {formatCallDuration(line.start_ms / 1000)}
          </Text>
          <YStack flex={1}>
            {line.speaker ? (
              <Text fontWeight="700" fontSize="$2">
                {line.speaker}
              </Text>
            ) : null}
            <Text selectable>{line.text}</Text>
          </YStack>
        </XStack>
      ))}
    </YStack>
  );
}

/** The Transcript tab: every line in order, with its time and speaker, searched on the server. */
export function TranscriptTab({ id, ready }: Readonly<Props>) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  if (!ready) return <StateView inline empty={t('notetaker.transcript.notReady')} />;
  return (
    <YStack gap="$3" testID="transcript-tab">
      <SearchBar
        value={typed}
        onChange={setTyped}
        placeholder={t('notetaker.transcript.search')}
        testID="transcript-search"
      />
      <TranscriptLines id={id} search={search} />
    </YStack>
  );
}

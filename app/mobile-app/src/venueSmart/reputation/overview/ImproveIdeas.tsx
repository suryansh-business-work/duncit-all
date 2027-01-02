import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { VenueSmartReputationSuggestImprovementsDocument } from '../mutations';
import { HelpLine, SectionCard } from '../parts';

interface Idea {
  text: string;
  at?: string | null;
  cached?: boolean | null;
}

/**
 * AI improvement ideas from the last 90 days of Duncit feedback: the saved
 * one first, a fresh one on request. The same feedback answers from the saved
 * result, and the note says so.
 */
export function ImproveIdeas({
  venueId,
  saved,
}: Readonly<{ venueId: string; saved: Idea | null }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { accent } = useThemeColors();
  const [idea, setIdea] = useState<Idea | null>(saved);
  const action = useVenueSmartAction('suggestImprovements', t('venueReputation.common.failed'));

  const suggest = async () => {
    const answer = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationSuggestImprovementsDocument,
        { venue_id: venueId },
        { auth: true },
      ),
    );
    if (answer) setIdea(answer.suggestVenueImprovements);
  };

  return (
    <SectionCard title={t('venueReputation.overview.ideas')} testID="reputation-ideas">
      {idea?.text ? (
        <Text testID="reputation-ideas-text" fontSize={14} color="$color" lineHeight={20}>
          {idea.text}
        </Text>
      ) : null}
      {idea?.cached && idea.at ? (
        <HelpLine
          testID="reputation-ideas-cached"
          text={t('venueReputation.overview.ideasCached', {
            vars: { date: fmt.formatDate(idea.at) },
          })}
        />
      ) : null}
      <HelpLine text={t('venueReputation.overview.aiNote')} />
      <DuncitButton
        testID="reputation-ideas-button"
        label={t('venueReputation.overview.ideasButton')}
        variant="soft"
        icon={<MaterialIcons name="auto-awesome" size={18} color={accent} />}
        fullWidth
        loading={action.busy}
        disabled={action.busy}
        onPress={() => fireAndForget(suggest())}
      />
      <ActionError message={action.error} testID="reputation-ideas-error" />
    </SectionCard>
  );
}

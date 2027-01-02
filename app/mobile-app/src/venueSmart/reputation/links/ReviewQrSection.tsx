import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import {
  VenueReviewSource,
  type VenueSmartReputationReviewLinkQuery,
} from '@/generated/graphql/graphql';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { HelpLine, SectionCard } from '../parts';
import { VenueSmartReputationReviewLinkDocument } from '../queries';
import { makeReviewLinkSchema, REPUTATION_LIMITS, type ReviewLinkValues } from '../schemas';
import { useReputationSettings } from '../useReputation';
import { ReviewQrResult } from './ReviewQrResult';

export type ReviewLink = VenueSmartReputationReviewLinkQuery['venueReviewLink'];

const SOURCES = Object.values(VenueReviewSource);

/**
 * A review QR for one placement (the venue, a table, the bill, an NFC tag…),
 * with an optional label so its scans are counted apart. Every QR offers both
 * Google's review page and Duncit feedback to everybody.
 */
export function ReviewQrSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const settings = useReputationSettings(venueId);
  const [link, setLink] = useState<ReviewLink | null>(null);
  const action = useVenueSmartAction('makeReviewLink', t('venueReputation.common.failed'));
  const schema = useMemo(() => makeReviewLinkSchema(t), [t]);
  const { control, handleSubmit, setValue, watch } = useForm<ReviewLinkValues>({
    resolver: zodResolver(schema),
    defaultValues: { source: VenueReviewSource.Venue, ref: '' },
  });
  const source = watch('source');
  const noPlace = settings.data?.google_place_id === '';

  const make = handleSubmit(async (values) => {
    const answer = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationReviewLinkDocument,
        { venue_id: venueId, source: values.source, ref: values.ref || null },
        { auth: true },
      ),
    );
    if (answer) setLink(answer.venueReviewLink);
  });

  return (
    <YStack gap={16}>
      <SectionCard title={t('venueReputation.tabs.links')} testID="reputation-links-section">
        <HelpLine text={t('venueReputation.links.intro')} />
        {noPlace ? (
          <HelpLine testID="reputation-links-no-place" text={t('venueReputation.links.noPlace')} />
        ) : null}
        <StatementChoice<VenueReviewSource>
          testID="reputation-links-source"
          label={t('venueReputation.links.source')}
          options={SOURCES.map((value) => ({
            value,
            label: t(`venueReputation.links.sources.${value}`),
          }))}
          value={source}
          onChange={(next) => {
            setValue('source', next);
            setLink(null);
          }}
        />
        <FormTextField
          control={control}
          name="ref"
          label={t('venueReputation.links.ref')}
          hint={t('venueReputation.links.refHint')}
          maxLength={REPUTATION_LIMITS.refMax}
          autoCapitalize="none"
        />
        <DuncitButton
          testID="reputation-links-make"
          label={t('venueReputation.links.make')}
          loading={action.busy}
          disabled={action.busy}
          onPress={() => fireAndForget(make())}
        />
        <ActionError message={action.error} testID="reputation-links-error" />
      </SectionCard>
      {link ? (
        <SurfaceCard gap={8}>
          <ReviewQrResult link={link} />
          {source === VenueReviewSource.Nfc ? (
            <HelpLine testID="reputation-links-nfc" text={t('venueReputation.links.nfcHint')} />
          ) : null}
        </SurfaceCard>
      ) : null}
    </YStack>
  );
}

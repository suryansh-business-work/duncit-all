import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { useReputationCopy } from '../copy';
import { ReviewLinkForm, type ReviewLinkValues } from '../forms/review-link';
import Panel from '../Panel';
import { REVIEW_LINK } from '../reputation.documents';
import type { SectionProps } from '../section.types';
import QrResult from './QrResult';

/** Review QR codes: one for the venue, a table, the bill, after a pod or a visit, or an NFC tag; each offers Google's review page and Duncit feedback to everyone. */
export default function LinksTab({ venueId, settings }: Readonly<SectionProps>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  const [asked, setAsked] = useState<ReviewLinkValues | null>(null);
  const { data, error, refetch } = useQuery(REVIEW_LINK, {
    variables: { venue_id: venueId, source: asked?.source ?? 'VENUE', ref: asked?.ref || null },
    skip: !asked,
  });
  const link = data?.venueReviewLink;
  return (
    <Stack spacing={2} data-testid="reputation-links">
      <Typography variant="body2">{t('venueReputation.links.intro')}</Typography>
      {settings.google_place_id ? null : (
        <Alert severity="warning" data-testid="reputation-links-no-place">
          {t('venueReputation.links.noPlace')}
        </Alert>
      )}
      <Panel title={t('venueReputation.tabs.links')} testId="reputation-links-make">
        <ReviewLinkForm onSubmit={setAsked} />
      </Panel>
      {asked ? (
        <LoadState loading={!link} error={link ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.link')} testId="reputation-link">
          {link ? <QrResult link={link} /> : null}
        </LoadState>
      ) : null}
    </Stack>
  );
}

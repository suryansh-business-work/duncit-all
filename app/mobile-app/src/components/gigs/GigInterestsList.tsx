import { useCallback, useState } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import type { GigInterest } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { GigJobInterestsDocument } from '@/graphql/gigs';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { GigContactActions } from './GigContactActions';
import { ContactSharingNotice } from './GigNote';

function InterestCard({ row }: Readonly<{ row: GigInterest }>) {
  const { t } = useTranslation();
  const { contact } = row;
  const testID = `gig-interest-${row.id}`;
  return (
    <SurfaceCard gap={10} testID={testID}>
      <XStack gap={12} alignItems="center">
        <XStack
          width={44}
          height={44}
          borderRadius={22}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$primary"
          aria-hidden
        >
          <Text fontSize={17} fontWeight="700" color="$onPrimary">
            {row.freelancer_name.charAt(0).toUpperCase()}
          </Text>
        </XStack>
        <YStack flex={1} gap={2}>
          <Text fontSize={15} fontWeight="700" color="$color">
            {row.freelancer_name}
          </Text>
          {row.skills.length > 0 ? (
            <Text fontSize={13} color="$muted" aria-label={t('gigJobs.interests.skills')}>
              {row.skills.join(', ')}
            </Text>
          ) : null}
        </YStack>
      </XStack>
      {row.message ? (
        <Text fontSize={13.5} color="$color">
          {row.message}
        </Text>
      ) : null}
      <Text fontSize={12.5} color="$muted">
        {[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')}
      </Text>
      <GigContactActions contact={contact} testID={testID} />
    </SurfaceCard>
  );
}

/** The poster's view of who is interested, each with their contact. mWeb twin: GigInterestsList. */
export function GigInterestsList({ jobId }: Readonly<{ jobId: string }>) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<GigInterest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setRows(
      (await graphqlRequest(GigJobInterestsDocument, { job_id: jobId }, { auth: true }))
        .gigJobInterests,
    );
    setFailed(false);
  }, [jobId]);
  useReloadableQuery(load, { onError: () => setFailed(true) });

  let body;
  if (failed && !rows) {
    body = (
      <Text fontSize={13} color="$danger">
        {t('gigJobs.interests.loadFailed')}
      </Text>
    );
  } else if (!rows) {
    body = <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />;
  } else if (rows.length === 0) {
    body = (
      <Text fontSize={13} color="$muted">
        {t('gigJobs.interests.empty')}
      </Text>
    );
  } else {
    body = (
      <>
        {rows.map((row) => (
          <InterestCard key={row.id} row={row} />
        ))}
        <ContactSharingNotice />
      </>
    );
  }

  return (
    <YStack gap={12} testID="gig-interests">
      <Text fontSize={16} fontWeight="700" color="$color" role="heading">
        {rows && rows.length > 0
          ? t('gigJobs.interests.count', { count: rows.length })
          : t('gigJobs.interests.title')}
      </Text>
      {body}
    </YStack>
  );
}

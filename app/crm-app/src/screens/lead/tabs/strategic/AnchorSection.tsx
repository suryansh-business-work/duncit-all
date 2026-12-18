import { Text, XStack, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';
import {
  STRATEGIC_CENTRE_KEY,
  STRATEGIC_LOCATION_SOURCE_KEY,
  strategicPlaceText,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { StrategicEntity } from '@/features/strategic/strategicTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import { CrmAppResolveStrategicLocationDocument } from '@/graphql/strategic';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { DetailRow } from '../parts/DetailRow';
import { TabAlert } from '../TabAlert';
import { ActionNotice } from './ActionNotice';
import { OnboardingStatusChip, ResearchStatusChip, ScoreChip, TypeChip } from './StrategicChips';
import { WebButton } from './StrategicLinks';

/** Where the centre is, how it was found and when; only what is known. */
function CentreFacts({ anchor }: Readonly<{ anchor: StrategicEntity }>) {
  const { t } = useTranslation();
  const { centre_kind, location_source, location_verified_at } = anchor;
  const source = location_source
    ? t('strategic.anchor.foundVia', {
        vars: { source: t(STRATEGIC_LOCATION_SOURCE_KEY[location_source]) },
      })
    : '';
  const checked = location_verified_at
    ? t('strategic.anchor.verifiedOn', { vars: { date: formatDate(location_verified_at) } })
    : '';
  const place = anchor.address || strategicPlaceText(anchor);
  const facts = [
    {
      label: t('strategic.anchor.centre'),
      value: centre_kind ? t(STRATEGIC_CENTRE_KEY[centre_kind]) : '',
    },
    {
      label: t('strategic.contact.address'),
      value: [anchor.location_label, place].filter(Boolean).join(', '),
    },
    {
      label: t('strategic.anchor.source'),
      value: [source, checked].filter(Boolean).join(', '),
    },
  ].filter((fact) => fact.value !== '');
  return (
    <YStack>
      {facts.map((fact) => (
        <DetailRow key={fact.label} label={fact.label} value={fact.value} />
      ))}
    </YStack>
  );
}

interface Props {
  anchor: StrategicEntity;
  onChanged: () => void;
}

/** Who the research is around: its place and how sure that is, its standing and its records. */
export function AnchorSection({ anchor, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();
  const locate = async () => {
    const asked = await action.act('locate', async () => {
      const { resolveStrategicLocation } = await gqlRequest(
        CrmAppResolveStrategicLocationDocument,
        { id: anchor.id },
      );
      return resolveStrategicLocation.resolved
        ? { message: t('strategic.anchor.placeFound'), tone: 'success' }
        : { message: t('strategic.anchor.placeNotFound'), tone: 'warning' };
    });
    if (asked) onChanged();
  };
  return (
    <YStack gap="$2" testID="strategic-anchor">
      <Text fontWeight="700" fontSize="$5" role="heading">
        {anchor.name}
      </Text>
      <XStack gap="$2" flexWrap="wrap">
        <TypeChip type={anchor.entity_type} />
        <OnboardingStatusChip status={anchor.onboarding_status} />
        <ResearchStatusChip status={anchor.research_status} />
        <ScoreChip label={t('strategic.anchor.quality')} score={anchor.quality_score} />
      </XStack>
      {typeof anchor.lat === 'number' ? (
        <CentreFacts anchor={anchor} />
      ) : (
        <TabAlert tone="warning" testID="strategic-no-place">
          {t('strategic.anchor.noPlace')}
        </TabAlert>
      )}
      {anchor.identity_pending ? (
        <TabAlert tone="warning" testID="strategic-identity-pending">
          {anchor.identity_note || t('strategic.anchor.identityPending')}
        </TabAlert>
      ) : null}
      <ActionNotice action={action} testID="strategic-anchor-notice" />
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('strategic.anchor.refreshPlace')}
          size="sm"
          variant="outline"
          loading={action.busy !== null}
          onPress={locate}
          testID="strategic-locate"
        />
        <WebButton
          href={anchor.directions_url}
          label={t('strategic.anchor.directions')}
          testID="strategic-directions"
        />
        <WebButton
          href={anchor.partner_url}
          label={t('strategic.anchor.openPartner')}
          testID="strategic-partner"
        />
        <WebButton
          href={anchor.onboarding_url}
          label={t('strategic.anchor.openHere')}
          testID="strategic-open-onboarding"
        />
      </XStack>
    </YStack>
  );
}

import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import type { NearbyCentres, NearbyMap } from '@/features/nearby/nearbyTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import { FindNearbyForm, type NearbyMapValues } from '@/forms/find-nearby';
import { CrmAppFindNearbyDocument, CrmAppNearbyCentresDocument } from '@/graphql/strategicNearby';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from '../strategic/ActionNotice';

interface Props {
  map: NearbyMap;
  /** The list as the server made it. A lead's record can become its partner's, so it may carry another id. */
  onFound: (map: NearbyMap) => void;
  onCancel?: () => void;
}

/** Offers the addresses on record and looks around the chosen one. They are read only once this is open: each read is audited. */
export function FindNearby({ map, onFound, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();
  const anchorId = map.anchor.id;
  const query = useGqlQuery(CrmAppNearbyCentresDocument, { anchor_id: anchorId });
  const [readAgain, setReadAgain] = useState<NearbyCentres | null>(null);
  const centres = readAgain ?? query.data?.strategicNearbyCentres;

  const submit = (values: NearbyMapValues) =>
    action.act('find', async () => {
      // This screen narrows by category in the list, so the list itself always holds every category.
      const input = { anchor_id: anchorId, ...values, category_ids: [] };
      onFound((await gqlRequest(CrmAppFindNearbyDocument, { input })).findStrategicNearby);
      return null;
    });
  const readInstagram = () =>
    action.act('instagram', async () => {
      const variables = { anchor_id: anchorId, refresh: true };
      const answer = await gqlRequest(CrmAppNearbyCentresDocument, variables);
      setReadAgain(answer.strategicNearbyCentres);
      return null;
    });

  return (
    <YStack {...SURFACE} gap="$3" testID="nearby-find">
      <Text color="$muted">
        {map.status === 'NEVER'
          ? `${t('strategic.nearby.never')} ${t('strategic.nearby.onlyExisting')}`
          : t('strategic.nearby.onlyExisting')}
      </Text>
      {centres ? (
        <FindNearbyForm
          key={centres.options.map((option) => option.key).join('|')}
          map={map}
          centres={centres}
          reading={action.busy === 'instagram'}
          onSubmit={submit}
          onReadAgain={readInstagram}
          onCancel={onCancel}
        />
      ) : (
        <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />
      )}
      <ActionNotice action={action} testID="nearby-find-notice" />
    </YStack>
  );
}

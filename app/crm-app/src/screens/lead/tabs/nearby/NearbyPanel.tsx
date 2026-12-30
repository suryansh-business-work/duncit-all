import { useState } from 'react';
import { YStack } from 'tamagui';

import type { NearbyMap } from '@/features/nearby/nearbyTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import { StrategicShortlistForm, type StrategicShortlistValues } from '@/forms/strategic-shortlist';
import {
  CrmAppRefreshNearbyDocument,
  CrmAppSaveNearbyShortlistDocument,
} from '@/graphql/strategicNearby';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from '../strategic/ActionNotice';
import { TabSheet } from '../TabSheet';
import { AreaUsersSheet } from './AreaUsersSheet';
import { FindNearby } from './FindNearby';
import { MatchesSection } from './MatchesSection';
import { NearbySummary } from './NearbySummary';
import { NearbyToolbar } from './NearbyToolbar';
import { PdfSheet } from './PdfSheet';
import { ReadinessSection } from './ReadinessSection';
import { ShortlistsSheet } from './ShortlistsSheet';

interface Picked {
  ids: string[];
  /** Once they are on a shortlist. */
  done?: () => void;
}

interface Props {
  map: NearbyMap;
  onMap: (map: NearbyMap) => void;
}

/**
 * One lead and everybody Duncit already has around it, as the portal's
 * workspace lays it out, stacked for a phone: the address it is measured from
 * and what can be done with the list, then the matches.
 */
export function NearbyPanel({ map, onMap }: Readonly<Props>) {
  const { t } = useTranslation();
  const { anchor, can_manage: manage } = map;
  const made = map.status === 'READY';
  const action = useStrategicAction();
  const [finding, setFinding] = useState(!made);
  const [sheet, setSheet] = useState<'pdf' | 'shortlists' | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [usersOpen, setUsersOpen] = useState(false);

  const take = (next: NearbyMap) => {
    onMap(next);
    setFinding(next.status !== 'READY');
  };
  const found = (next: NearbyMap) => {
    take(next);
    if (next.status === 'UNRESOLVED') {
      action.say({ message: t('strategic.nearby.verify.title'), tone: 'warning' });
    } else {
      const message = t('strategic.nearby.found', { count: next.total });
      action.say({ message, tone: 'success' });
    }
  };
  /** Makes the list again from the CRM, with the same address and radius. */
  const refresh = () =>
    action.act('refresh', async () => {
      const variables = { anchor_id: anchor.id };
      take((await gqlRequest(CrmAppRefreshNearbyDocument, variables)).refreshStrategicNearby);
      return { message: t('strategic.nearby.refreshDone'), tone: 'success' };
    });
  const shortlist = async ({ ids, done }: Picked, values: StrategicShortlistValues) => {
    setPicked(null);
    const saved = await action.act('shortlist', async () => {
      const input = { ...values, anchor_id: anchor.id, record_ids: ids };
      await gqlRequest(CrmAppSaveNearbyShortlistDocument, { input });
      return { message: t('strategic.shortlist.saved'), tone: 'success' };
    });
    if (saved) done?.();
  };

  return (
    <YStack gap="$3" testID="nearby">
      <NearbySummary map={map} />
      <NearbyToolbar
        map={map}
        finding={finding}
        refreshing={action.busy === 'refresh'}
        onChange={() => setFinding(!finding)}
        onRefresh={refresh}
        onSheet={setSheet}
      />
      <ActionNotice action={action} testID="nearby-notice" />
      {finding && manage ? (
        <FindNearby
          key={`find-${anchor.id}`}
          map={map}
          onFound={found}
          onCancel={made ? () => setFinding(false) : undefined}
        />
      ) : null}
      <ReadinessSection map={map} onUsers={() => setUsersOpen(true)} />
      {made ? (
        <MatchesSection
          key={`matches-${anchor.id}`}
          map={map}
          onShortlist={(ids, done) => setPicked({ ids, done })}
        />
      ) : null}
      {usersOpen ? (
        <AreaUsersSheet anchorId={anchor.id} onClose={() => setUsersOpen(false)} />
      ) : null}
      {sheet === 'shortlists' ? (
        <ShortlistsSheet anchorId={anchor.id} canManage={manage} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'pdf' ? (
        <PdfSheet
          anchorId={anchor.id}
          onClose={() => setSheet(null)}
          onShortlist={(ids) => {
            // A phone shows one sheet at a time.
            setSheet(null);
            setPicked({ ids });
          }}
        />
      ) : null}
      {picked ? (
        <TabSheet
          open
          title={t('strategic.shortlist.dialogTitle')}
          onClose={() => setPicked(null)}
          testID="nearby-shortlist-sheet"
        >
          <StrategicShortlistForm
            onSubmit={(values) => shortlist(picked, values)}
            onCancel={() => setPicked(null)}
          />
        </TabSheet>
      ) : null}
    </YStack>
  );
}

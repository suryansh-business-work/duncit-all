import { Fragment, useState, type ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { strategicWebUrl } from '@duncit/utils';

import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { ListControls } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { ListToolsButton, useRowTicks, type RowTicks } from '@/features/list-tools';
import type { NearbyMatch } from '@/features/nearby/nearbyTypes';
import type { NearbyMatches } from '@/features/nearby/useNearbyMatches';
import { useTranslation } from '@/hooks/useTranslation';
import { openWeb, useOpenLead } from '../strategic/StrategicLinks';
import { MatchCard } from './MatchCard';

/** How many routes the server measures in one go. */
const MEASURE_MAX = 25;

interface Actions {
  measuring: boolean;
  onMeasure: (ids: string[]) => void;
  /** Puts these on a shortlist; `done` once they are. */
  onShortlist: (ids: string[], done: () => void) => void;
}

/** What can be done with the ticked matches together. */
function TickedActions({
  ticks,
  measuring,
  onMeasure,
  onShortlist,
}: Readonly<Actions & { ticks: RowTicks }>) {
  const { t } = useTranslation();
  const tooMany = ticks.count > MEASURE_MAX;
  return (
    <YStack gap="$2" testID="nearby-ticked">
      {tooMany ? (
        <Text role="status">
          {t('strategic.nearby.measureMax', { vars: { max: MEASURE_MAX } })}
        </Text>
      ) : null}
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('strategic.shortlist.save', { count: ticks.count })}
          size="sm"
          onPress={() => onShortlist(ticks.ids, ticks.clear)}
          testID="nearby-shortlist-ticked"
        />
        <DuncitButton
          label={t('strategic.nearby.measureFor', { count: ticks.count })}
          size="sm"
          variant="outline"
          disabled={tooMany}
          loading={measuring}
          onPress={() => onMeasure(ticks.ids)}
          testID="nearby-measure-ticked"
        />
      </XStack>
    </YStack>
  );
}

interface Props extends Actions {
  matches: NearbyMatches;
  canManage: boolean;
  selectedId: string | null;
  /** Drawn under the match that is picked. */
  selected: ReactNode;
  onSelect: (id: string) => void;
  onMap: (id: string) => void;
  onContact: (id: string) => void;
}

/** Everybody nearby as a list: the portal table's search, sort and filters, ticks, and each one's actions. */
export function MatchList({
  matches,
  canManage,
  selectedId,
  selected,
  onSelect,
  onMap,
  onContact,
  ...actions
}: Readonly<Props>) {
  const { t } = useTranslation();
  const openLead = useOpenLead();
  const [menu, setMenu] = useState<NearbyMatch | null>(null);
  const { list } = matches;
  const ticks = useRowTicks(list.viewKey);

  const actionsFor = (match: NearbyMatch): SheetAction[] => {
    const { record_id: id, crm_lead_id: leadId } = match;
    const partnerUrl = strategicWebUrl(match.partner_url);
    const directionsUrl = strategicWebUrl(match.directions_url);
    const offered: (SheetAction | false)[] = [
      { key: 'map', label: t('strategic.results.onMap'), icon: 'place', onPress: () => onMap(id) },
      canManage &&
        match.has_contact && {
          key: 'contact',
          label: t('strategic.results.viewContact'),
          icon: 'contacts',
          onPress: () => onContact(id),
        },
      canManage && {
        key: 'measure',
        label: t('strategic.nearby.measure'),
        icon: 'route',
        onPress: () => actions.onMeasure([id]),
      },
      !!leadId && {
        key: 'crm',
        label: t('strategic.anchor.openCrm'),
        icon: 'badge',
        onPress: () => openLead(leadId, match.entity_type),
      },
      !!partnerUrl && {
        key: 'partner',
        label: t('strategic.anchor.openPartner'),
        icon: 'open-in-new',
        onPress: () => openWeb(partnerUrl),
      },
      !!directionsUrl && {
        key: 'directions',
        label: t('strategic.anchor.directions'),
        icon: 'directions',
        onPress: () => openWeb(directionsUrl),
      },
    ];
    return offered.filter((action) => action !== false);
  };
  const nothing = !list.loading && list.rows.length === 0;

  return (
    <YStack gap="$2" testID="nearby-list">
      <ListControls
        fields={matches.fields}
        controls={list.controls}
        searchPlaceholder={t('strategic.nearby.search')}
        trailing={<ListToolsButton source={matches.source} testID="nearby-tools" />}
        testID="nearby-controls"
      />
      {ticks.count > 0 ? <TickedActions ticks={ticks} {...actions} /> : null}
      {list.rows.map((row) => (
        <Fragment key={row.id}>
          <MatchCard
            match={row}
            selected={row.record_id === selectedId}
            onSelect={onSelect}
            onMore={setMenu}
            onContact={canManage ? onContact : undefined}
            tick={
              canManage ? { checked: ticks.has(row.record_id), toggle: ticks.toggle } : undefined
            }
          />
          {row.record_id === selectedId ? selected : null}
        </Fragment>
      ))}
      <StateView
        inline
        loading={list.loading}
        error={list.error}
        empty={nothing ? t('strategic.nearby.empty') : null}
        emptyIcon="travel-explore"
        onRetry={list.reload}
      />
      {list.hasMore && !list.loading ? (
        <DuncitButton
          label={t('crmApp.leads.loadMore')}
          variant="outline"
          fullWidth
          onPress={list.loadMore}
          testID="nearby-load-more"
        />
      ) : null}
      <ActionSheet
        open={menu !== null}
        title={menu?.name ?? ''}
        actions={menu ? actionsFor(menu) : []}
        onClose={() => setMenu(null)}
        testID="nearby-menu"
      />
    </YStack>
  );
}

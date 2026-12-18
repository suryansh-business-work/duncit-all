import { Fragment, useState, type ReactNode } from 'react';
import { YStack } from 'tamagui';
import { strategicWebUrl } from '@duncit/utils';

import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { ListControls } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { ListToolsButton } from '@/features/list-tools';
import type { StrategicResult } from '@/features/strategic/strategicTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import type { StrategicResults } from '@/features/strategic/useStrategicResults';
import {
  CrmAppRefreshStrategicResearchDocument,
  CrmAppSyncStrategicCrmDocument,
} from '@/graphql/strategic';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from './ActionNotice';
import { ResultCard } from './ResultCard';
import { openWeb, useOpenLead } from './StrategicLinks';

interface Props {
  anchorId: string;
  results: StrategicResults;
  selectedId: string | null;
  /** Drawn under the partner that is picked. */
  selected: ReactNode;
  onSelect: (id: string) => void;
  onMap: (id: string) => void;
  onContact: (id: string) => void;
  onScores: (id: string) => void;
  /** Something about the network changed at the server. */
  onChanged: () => void;
}

/** The partners as a list: the portal table's search, sort and filters, and each one's actions. */
export function ResultList({
  anchorId,
  results,
  selectedId,
  selected,
  onSelect,
  onMap,
  onContact,
  onScores,
  onChanged,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const openLead = useOpenLead();
  const action = useStrategicAction();
  const [menu, setMenu] = useState<StrategicResult | null>(null);
  const { list } = results;

  const syncCrm = async (id: string) => {
    const done = await action.act('sync', async () => {
      const { syncStrategicCrm } = await gqlRequest(CrmAppSyncStrategicCrmDocument, { id });
      const vars = { message: syncStrategicCrm.message };
      return { message: t('strategic.actions.crmDone', { vars }), tone: 'success' };
    });
    if (done) onChanged();
  };
  const research = async (id: string, name: string) => {
    const started = await action.act('refresh', async () => {
      const variables = { anchor_id: anchorId, target_id: id };
      await gqlRequest(CrmAppRefreshStrategicResearchDocument, variables);
      const vars = { name };
      return { message: t('strategic.actions.refreshStarted', { vars }), tone: 'success' };
    });
    if (started) onChanged();
  };
  const actionsFor = ({ entity }: StrategicResult): SheetAction[] => {
    const { id, name, crm_lead_id: leadId } = entity;
    const partnerUrl = strategicWebUrl(entity.partner_url);
    const onboardingUrl = strategicWebUrl(entity.onboarding_url);
    const links: (SheetAction | false)[] = [
      !!leadId && {
        key: 'crm',
        label: t('strategic.anchor.openCrm'),
        icon: 'badge',
        onPress: () => openLead(leadId, entity.entity_type),
      },
      !!partnerUrl && {
        key: 'onboarding',
        label: t('strategic.anchor.openPartner'),
        icon: 'open-in-new',
        onPress: () => openWeb(partnerUrl),
      },
      !!onboardingUrl && {
        key: 'strategic',
        label: t('strategic.anchor.openHere'),
        icon: 'hub',
        onPress: () => openWeb(onboardingUrl),
      },
    ];
    return [
      {
        key: 'contact',
        label: t('strategic.results.viewContact'),
        icon: 'contacts',
        onPress: () => onContact(id),
      },
      {
        key: 'map',
        label: t('strategic.results.onMap'),
        icon: 'place',
        onPress: () => onMap(id),
      },
      {
        key: 'scores',
        label: t('strategic.results.scores'),
        icon: 'insights',
        onPress: () => onScores(id),
      },
      ...links.filter((link) => link !== false),
      {
        key: 'sync',
        label: t('strategic.results.syncCrm'),
        icon: 'sync',
        onPress: () => syncCrm(id),
      },
      {
        key: 'refresh',
        label: t('strategic.results.refresh'),
        icon: 'refresh',
        onPress: () => research(id, name),
      },
    ];
  };
  const nothing = !list.loading && list.rows.length === 0;

  return (
    <YStack gap="$2" testID="strategic-results">
      <ListControls
        fields={results.fields}
        controls={list.controls}
        searchPlaceholder={t('strategic.results.search')}
        trailing={<ListToolsButton source={results.source} testID="strategic-tools" />}
        testID="strategic-list"
      />
      <ActionNotice action={action} testID="strategic-results-notice" />
      {list.rows.map((row) => (
        <Fragment key={row.id}>
          <ResultCard
            row={row}
            selected={row.entity.id === selectedId}
            onSelect={onSelect}
            onContact={onContact}
            onScores={onScores}
            onMore={setMenu}
          />
          {row.entity.id === selectedId ? selected : null}
        </Fragment>
      ))}
      <StateView
        inline
        loading={list.loading}
        error={list.error}
        empty={nothing ? t('strategic.results.empty') : null}
        emptyIcon="hub"
        onRetry={list.reload}
      />
      {list.hasMore && !list.loading ? (
        <DuncitButton
          label={t('crmApp.leads.loadMore')}
          variant="outline"
          fullWidth
          onPress={list.loadMore}
          testID="strategic-load-more"
        />
      ) : null}
      <ActionSheet
        open={menu !== null}
        title={menu?.entity.name ?? ''}
        actions={menu ? actionsFor(menu) : []}
        onClose={() => setMenu(null)}
        testID="strategic-result-menu"
      />
    </YStack>
  );
}

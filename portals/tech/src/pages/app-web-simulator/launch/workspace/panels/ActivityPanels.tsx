import { useMemo, useState } from 'react';
import { Box, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import type { LiveEvent } from '../live/useLiveSession';
import type { WorkspaceSession } from '../queries';
import type { Rights } from '../rights';
import type { Steps } from '../useSteps';
import EventList from './EventList';
import ScenarioPanel from './scenario/ScenarioPanel';
import SnapshotPanel from './SnapshotPanel';
import StepsPanel, { type DraftStep } from './steps/StepsPanel';

type Panel = 'activity' | 'console' | 'network' | 'snapshot' | 'scenario' | 'steps';

const LABEL_KEY: Readonly<Record<Panel, string>> = {
  activity: 'simulator.panel.activity',
  console: 'simulator.panel.console',
  network: 'simulator.panel.network',
  snapshot: 'simulator.panel.snapshot',
  scenario: 'simulator.panel.scenario',
  steps: 'simulator.panel.steps',
};

const TECHNICAL: ReadonlySet<string> = new Set(['CONSOLE', 'NETWORK']);

interface Props {
  session: WorkspaceSession;
  rights: Rights;
  events: readonly LiveEvent[];
  steps: Steps;
}

function panelsFor({ interact, steps }: Rights): Panel[] {
  return ['activity', 'console', 'network', ...(interact ? (['snapshot'] as const) : []), ...(steps ? (['scenario', 'steps'] as const) : [])];
}

function PanelBody({ panel, session, events, steps }: Readonly<Omit<Props, 'rights'> & { panel: Panel }>) {
  const { t } = useTranslation();
  // Kept here, so looking something up in another panel loses neither.
  const [draft, setDraft] = useState<DraftStep[]>([]);
  const [runId, setRunId] = useState('');
  if (panel === 'snapshot') return <SnapshotPanel sessionId={session.id} />;
  if (panel === 'scenario') return <ScenarioPanel session={session} runId={runId} onRun={setRunId} />;
  if (panel === 'steps') return <StepsPanel steps={steps} draft={draft} onDraft={setDraft} />;
  if (panel === 'console') return <EventList events={events.filter(({ category }) => category === 'CONSOLE')} label={t('simulator.panel.console')} emptyTitle={t('simulator.activity.noConsole')} />;
  if (panel === 'network') return <EventList events={events.filter(({ category }) => category === 'NETWORK')} label={t('simulator.panel.network')} emptyTitle={t('simulator.activity.noNetwork')} />;
  return <EventList events={events.filter(({ category }) => !TECHNICAL.has(category))} label={t('simulator.panel.activity')} emptyTitle={t('simulator.activity.none')} />;
}

/** What is happening, and what can be run. A panel the person may not use is not offered. */
export default function ActivityPanels({ session, rights, events, steps }: Readonly<Props>) {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<Panel>[]>(
    () => panelsFor(rights).map((panel) => ({ value: panel, label: t(LABEL_KEY[panel]), testId: `simulator-panel-${panel}` })),
    [rights, t],
  );
  const tabs = useTabParam<Panel>({ items, fallback: 'activity' });
  return (
    <SectionCard title={t('simulator.panel.title')}>
      <Stack spacing={1.5}>
        <DuncitTabs {...tabs} idPrefix="simulator-panel" variant="scrollable" searchable={false} aria-label={t('simulator.panel.title')} />
        <Box {...tabPanelProps('simulator-panel', tabs.value)}>
          <PanelBody panel={tabs.value} session={session} events={events} steps={steps} />
        </Box>
      </Stack>
    </SectionCard>
  );
}

import { useMemo } from 'react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import DecisionsTab from './DecisionsTab';
import LessonsTab from './LessonsTab';

const PREFIX = 'workflow-decisions';

/** Agentic decision logs: every choice AI made, and what it was taught. Route: /decisions */
export default function DecisionsPage() {
  const { t } = useTranslation();
  const items = useMemo(
    () => [
      { value: 'decisions' as const, label: t('workflows.decisions.tabDecisions') },
      { value: 'lessons' as const, label: t('workflows.decisions.tabLessons') },
    ],
    [t]
  );
  const tabs = useTabParam<'decisions' | 'lessons'>({ items, fallback: 'decisions' });
  return (
    <Stack spacing={2}>
      <PageHeader title={t('workflows.decisions.title')} subtitle={t('workflows.decisions.subtitle')} />
      <DuncitTabs {...tabs} idPrefix={PREFIX} searchable={false} />
      <div {...tabPanelProps(PREFIX, tabs.value)}>{tabs.value === 'decisions' ? <DecisionsTab /> : <LessonsTab />}</div>
    </Stack>
  );
}

import { useMemo } from 'react';
import { Box } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/shell';
import PageHeader from '../shared/PageHeader';
import CustomContext from './CustomContext';
import PromptPreview from './PromptPreview';
import SourcesPanel from './SourcesPanel';

type Tab = 'sources' | 'custom' | 'preview';
const ID_PREFIX = 'ask-duncit-context';

/**
 * Ask Duncit › Prompt Context — where the assistant's context comes from
 * (each source a switch), what the team adds to it, and the whole prompt it
 * ends up with, source by source.
 */
export default function AskDuncitContextPage() {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<Tab>[]>(
    () => [
      { value: 'sources', label: t('ai.askDuncit.context.tabSources') },
      { value: 'custom', label: t('ai.askDuncit.context.tabCustom') },
      { value: 'preview', label: t('ai.askDuncit.context.tabPreview') },
    ],
    [t]
  );
  const tabs = useTabParam<Tab>({ items, fallback: 'sources' });
  return (
    <Box>
      <PageHeader title={t('ai.askDuncit.context.title')} subtitle={t('ai.askDuncit.context.subtitle')} />
      <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={t('ai.askDuncit.context.title')} searchable={false} />
      <Box {...tabPanelProps(ID_PREFIX, tabs.value)} sx={{ pt: 2 }}>
        {tabs.value === 'sources' && <SourcesPanel />}
        {tabs.value === 'custom' && <CustomContext />}
        {tabs.value === 'preview' && <PromptPreview />}
      </Box>
    </Box>
  );
}

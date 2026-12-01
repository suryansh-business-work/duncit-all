import { useCallback, useMemo } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps, type DuncitTabsState } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import type { TimelineDraft } from '../draft/useTimelineDraft';
import { brandOf, outputOf, patchItem, withBrand, withOutput, type BrandSettings, type Media, type OutputSettings, type Selection } from '../edits';
import ItemForm from './ItemForm';
import ItemPanel from './ItemPanel';
import { OUTPUT_FIELDS, brandFields } from './settingFields';

export type SideTab = 'item' | 'brand' | 'output';

interface Props {
  tabs: DuncitTabsState<SideTab>;
  draft: TimelineDraft;
  media: Media;
  selection: Selection | null;
}

const ID_PREFIX = 'simulator-editor';

function BrandPanel({ draft }: Readonly<{ draft: TimelineDraft }>) {
  const { timeline, apply } = draft;
  const brand = useMemo(() => brandOf(timeline), [timeline]);
  const { intro, outro, touches, captions } = brand;
  const fields = useMemo(() => brandFields({ intro, outro, touches, captions }), [captions, intro, outro, touches]);
  const onChange = useCallback((patch: Partial<BrandSettings>) => apply((current) => withBrand(current, patch), 'brand'), [apply]);
  return <ItemForm fields={fields} item={brand} onChange={onChange} />;
}

function OutputPanel({ draft }: Readonly<{ draft: TimelineDraft }>) {
  const { t } = useTranslation();
  const { timeline, apply } = draft;
  const output = useMemo(() => outputOf(timeline), [timeline]);
  const onChange = useCallback((patch: Partial<OutputSettings>) => apply((current) => withOutput(current, patch), 'output'), [apply]);
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('simulatorEditor.output.hint')}
      </Typography>
      <ItemForm fields={OUTPUT_FIELDS} item={output} onChange={onChange} />
    </Stack>
  );
}

/** What is selected, the brand, and the size of the finished file. */
export default function SidePanel({ tabs, draft, media, selection }: Readonly<Props>) {
  const { t } = useTranslation();
  const { timeline, apply } = draft;
  const onPatch = useCallback(
    (target: Selection, patch: object) => apply((current) => patchItem(current, media, target, patch), `${target.kind}:${target.id}`),
    [apply, media],
  );
  return (
    <Stack sx={{ height: '100%', minHeight: 0 }}>
      <DuncitTabs {...tabs} idPrefix={ID_PREFIX} searchable={false} variant="fullWidth" aria-label={t('simulatorEditor.inspector.tabsLabel')} />
      <Box {...tabPanelProps(ID_PREFIX, tabs.value)} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 2 }}>
        {tabs.value === 'item' && <ItemPanel timeline={timeline} media={media} selection={selection} onPatch={onPatch} />}
        {tabs.value === 'brand' && <BrandPanel draft={draft} />}
        {tabs.value === 'output' && <OutputPanel draft={draft} />}
      </Box>
    </Stack>
  );
}

import { useMemo, useRef, useState } from 'react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader, type PortalTourStep } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import RunsGuide from '../activity-page/RunsGuide';
import { MEDIA_TABS, TAB_KIND, type MediaTab } from './copy';
import MediaAssetDialog from './MediaAssetDialog';
import MediaDrawer from './MediaDrawer';
import MediaTable from './MediaTable';
import type { MediaAsset } from './queries';
import { canEditCreative } from './roles';

const TOUR_ID = 'marketing.mediaLibrary';

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'media-tabs', title: t('marketing.mediaLibrary.tourTabsTitle'), body: t('marketing.mediaLibrary.tourTabsBody') },
  { anchor: 'media-add', title: t('marketing.mediaLibrary.tourAddTitle'), body: t('marketing.mediaLibrary.tourAddBody') },
];

/** The dialog's state: closed, adding a new image, or editing one. */
type Editing = { open: false } | { open: true; asset: MediaAsset | null };

/**
 * Marketing › Create › Media Library: the logos, backgrounds, photos and
 * stickers banners are made from, one tab per kind. The tab is in the address,
 * so a link opens the same list.
 */
export default function MediaLibraryPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const canEdit = canEditCreative(user?.roles);
  const items = useMemo<DuncitTabItem<MediaTab>[]>(
    () => MEDIA_TABS.map((tab) => ({ value: tab.value, label: t(tab.label), testId: `media-tab-${tab.value}` })),
    [t],
  );
  const tabs = useTabParam({ items, fallback: 'all' as MediaTab });
  const kind = TAB_KIND[tabs.value];
  const refetchRef = useRef<(() => void) | null>(null);
  const [opened, setOpened] = useState<MediaAsset | null>(null);
  const [editing, setEditing] = useState<Editing>({ open: false });
  const refresh = () => refetchRef.current?.();

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="media-library-page">
      <PageHeader title={t('marketing.mediaLibrary.title')} subtitle={t('marketing.mediaLibrary.subtitle')} />
      <RunsGuide
        id={TOUR_ID}
        summary={t('marketing.mediaLibrary.introSummary')}
        steps={[t('marketing.mediaLibrary.introStep1'), t('marketing.mediaLibrary.introStep2'), t('marketing.mediaLibrary.introStep3')]}
        tour={tourSteps(t)}
      />
      <Box data-tour="media-tabs">
        <DuncitTabs {...tabs} idPrefix="media-library" searchable={false} variant="scrollable" scrollButtons="auto" />
      </Box>
      <Box {...tabPanelProps('media-library', tabs.value)}>
        <MediaTable kind={kind} canEdit={canEdit} onOpen={setOpened} onAdd={() => setEditing({ open: true, asset: null })} refetchRef={refetchRef} />
      </Box>
      <MediaDrawer
        asset={opened}
        canEdit={canEdit}
        onClose={() => setOpened(null)}
        onEdit={(asset) => setEditing({ open: true, asset })}
        onDeleted={refresh}
      />
      <MediaAssetDialog
        open={editing.open}
        asset={editing.open ? editing.asset : null}
        defaultKind={kind ?? 'LOGO'}
        onClose={() => setEditing({ open: false })}
        onSaved={(asset) => {
          // The drawer shows the image as it was just saved.
          if (opened?.id === asset.id) setOpened(asset);
          refresh();
        }}
      />
    </Stack>
  );
}

import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader, type PortalTourStep } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import RunsGuide from '../activity-page/RunsGuide';
import type { ReelDriveEntry } from '../reels/types';
import { MEDIA_TABS, TAB_KIND, type MediaTab } from './copy';
import { driveFileLink, kindOfDriveEntry } from './driveFile';
import { nameFromUrl } from './media-asset-form';
import FolderBar from './FolderBar';
import LibraryDriveView from './LibraryDriveView';
import MediaAssetDialog from './MediaAssetDialog';
import MediaDrawer from './MediaDrawer';
import MediaFolderDialog from './MediaFolderDialog';
import MediaTable from './MediaTable';
import MoveFileDialog from './MoveFileDialog';
import type { MediaAsset, MediaFolder } from './queries';
import { canEditCreative } from './roles';
import { useLibraryBrowse } from './useLibraryBrowse';
import { useLibraryLocation } from './useLibraryLocation';

const TOUR_ID = 'marketing.mediaLibrary';

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'media-folders', title: t('marketing.mediaLibrary.tourFoldersTitle'), body: t('marketing.mediaLibrary.tourFoldersBody') },
  { anchor: 'media-tabs', title: t('marketing.mediaLibrary.tourTabsTitle'), body: t('marketing.mediaLibrary.tourTabsBody') },
  { anchor: 'media-add', title: t('marketing.mediaLibrary.tourAddTitle'), body: t('marketing.mediaLibrary.tourAddBody') },
];

/** The file dialog's state: closed, adding a new file (maybe from a Drive file), or editing one. */
type Editing = { open: false } | { open: true; asset: MediaAsset | null; drive?: ReelDriveEntry };
/** The folder dialog's state: closed, making a folder here, or changing one. */
type FolderEditing = { open: false } | { open: true; folder: MediaFolder | null };

/**
 * Marketing › Create › Media Library: the logos, backgrounds, photos,
 * stickers, videos and sound files banners and reels are made from — in
 * folders, kept on ImageKit or the VPS, plus Google Drive folders shown live.
 * The folder, store and tab are in the address, so a link opens the same list.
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
  const place = useLibraryLocation();
  const client = useApolloClient();
  const { browse, error: browseError } = useLibraryBrowse(place.folderId);
  const folder = browse?.folder ?? null;
  const refetchRef = useRef<(() => void) | null>(null);
  const [opened, setOpened] = useState<MediaAsset | null>(null);
  const [editing, setEditing] = useState<Editing>({ open: false });
  const [folderEditing, setFolderEditing] = useState<FolderEditing>({ open: false });
  const [moving, setMoving] = useState<MediaAsset | null>(null);
  const refresh = () => {
    refetchRef.current?.();
    // Folder counts and lists change with files and folders: every browse result is read again.
    client.cache.evict({ fieldName: 'mediaLibraryBrowse' });
    client.cache.gc();
  };
  const drive = editing.open ? editing.drive : undefined;

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="media-library-page">
      <PageHeader title={t('marketing.mediaLibrary.title')} subtitle={t('marketing.mediaLibrary.subtitle')} />
      <RunsGuide
        id={TOUR_ID}
        summary={t('marketing.mediaLibrary.introSummary')}
        steps={[t('marketing.mediaLibrary.introStep1'), t('marketing.mediaLibrary.introStep2'), t('marketing.mediaLibrary.introStep3')]}
        tour={tourSteps(t)}
      />
      <Box data-tour="media-folders">
        <FolderBar
          browse={browse}
          error={browseError}
          canEdit={canEdit}
          store={place.store}
          onStore={place.setStore}
          onOpen={place.openFolder}
          onNewFolder={() => setFolderEditing({ open: true, folder: null })}
          onEditFolder={(current) => setFolderEditing({ open: true, folder: current })}
        />
      </Box>
      {folder?.source === 'DRIVE' ? (
        <LibraryDriveView folder={folder} canEdit={canEdit} onPick={(entry) => setEditing({ open: true, asset: null, drive: entry })} />
      ) : (
        <>
          <Box data-tour="media-tabs">
            <DuncitTabs {...tabs} idPrefix="media-library" searchable={false} variant="scrollable" scrollButtons="auto" />
          </Box>
          <Box {...tabPanelProps('media-library', tabs.value)}>
            <MediaTable
              kind={kind}
              folderId={place.folderId}
              store={place.store}
              canEdit={canEdit}
              onOpen={setOpened}
              onAdd={() => setEditing({ open: true, asset: null })}
              refetchRef={refetchRef}
            />
          </Box>
        </>
      )}
      <MediaDrawer
        asset={opened}
        canEdit={canEdit}
        onClose={() => setOpened(null)}
        onEdit={(asset) => setEditing({ open: true, asset })}
        onMove={setMoving}
        onDeleted={refresh}
      />
      <MediaAssetDialog
        open={editing.open}
        asset={editing.open ? editing.asset : null}
        defaultKind={kind ?? 'LOGO'}
        // A Drive file is copied to the top of the library: a Drive folder holds no library files.
        folder={folder?.source === 'LIBRARY' ? folder : null}
        prefill={drive ? { url: driveFileLink(drive.id), name: nameFromUrl(drive.name), kind: kindOfDriveEntry(drive) } : null}
        onClose={() => setEditing({ open: false })}
        onSaved={(asset) => {
          // The drawer shows the image as it was just saved.
          if (opened?.id === asset.id) setOpened(asset);
          refresh();
        }}
      />
      <MediaFolderDialog
        open={folderEditing.open}
        folder={folderEditing.open ? folderEditing.folder : null}
        parentId={place.folderId}
        onClose={() => setFolderEditing({ open: false })}
        onSaved={refresh}
      />
      <MoveFileDialog key={moving?.id ?? 'closed'} asset={moving} onClose={() => setMoving(null)} onMoved={() => {
        setOpened(null);
        refresh();
      }} />
    </Stack>
  );
}

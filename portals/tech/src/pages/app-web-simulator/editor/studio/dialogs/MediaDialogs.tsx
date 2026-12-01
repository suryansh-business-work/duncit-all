import { useCallback, useMemo } from 'react';
import { Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import EditorDialog from '../../EditorDialog';
import { ASSET_TITLE_KEY, type AssetKind } from '../../labels';
import RecordingPicker from '../../pickers/RecordingPicker';
import UploadPicker from '../../pickers/UploadPicker';
import type { ProjectAsset, RecordingRow, UploadRow } from '../../queries';
import type { ProjectMedia } from '../draft/project';
import type { StudioActions } from '../useStudioActions';

interface InVideoProps<T> {
  items: readonly T[];
  onAdd: (item: T) => void;
}

/** What the video already has, to put on the timeline again. */
function InThisVideo<T extends { id: string; name: string }>({ items, onAdd }: Readonly<InVideoProps<T>>) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  return (
    <Stack spacing={1} sx={{ mb: 2 }}>
      <Typography variant="subtitle2" component="h3">
        {t('simulatorEditor.pick.inVideo')}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {items.map((item) => (
          <DuncitButton key={item.id} size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => onAdd(item)} data-testid={`simulator-in-video-${item.id}`}>
            {item.name}
          </DuncitButton>
        ))}
      </Stack>
    </Stack>
  );
}

interface Props {
  media: ProjectMedia;
  actions: StudioActions;
  onClose: () => void;
}

/** Another recording for the video, or one of its own once more. */
export function RecordingDialog({ media, actions, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { recordings } = media;
  const { bringRecording, placeRecording, busy } = actions;
  const picked = useMemo(() => recordings.map((entry) => entry.id), [recordings]);
  const own = recordings.map((entry) => ({ id: entry.id, name: entry.title, duration_ms: entry.duration_ms }));
  const onPick = useCallback(
    async (row: RecordingRow) => {
      if (await bringRecording(row.id)) onClose();
    },
    [bringRecording, onClose],
  );
  const onAdd = (recording: (typeof own)[number]) => {
    placeRecording(recording);
    onClose();
  };
  return (
    <EditorDialog wide title={t('simulatorEditor.pick.recordingTitle')} onClose={onClose}>
      <InThisVideo items={own} onAdd={onAdd} />
      <RecordingPicker picked={picked} busy={busy} onPick={onPick} />
    </EditorDialog>
  );
}

/** A voice, some music or a picture from Uploads, or one the video already has. */
export function AssetDialog({ kind, media, actions, onClose }: Readonly<Props & { kind: AssetKind }>) {
  const { t } = useTranslation();
  const { bringAsset, placeAsset, busy } = actions;
  const own = media.assets.filter((asset) => asset.kind === kind);
  const onPick = useCallback(
    async (row: UploadRow) => {
      if (await bringAsset(row.id, kind)) onClose();
    },
    [bringAsset, kind, onClose],
  );
  const onAdd = (asset: ProjectAsset) => {
    placeAsset(asset);
    onClose();
  };
  return (
    <EditorDialog wide title={t(ASSET_TITLE_KEY[kind])} onClose={onClose}>
      <InThisVideo items={own} onAdd={onAdd} />
      <UploadPicker kind={kind === 'IMAGE' ? 'IMAGE' : 'AUDIO'} busy={busy} onPick={onPick} />
    </EditorDialog>
  );
}

import type { TimelineDraft } from '../draft/useTimelineDraft';
import type { StudioDialog } from '../EditToolbar';
import type { StudioActions } from '../useStudioActions';
import AutoEditDialog from './AutoEditDialog';
import { AssetDialog, RecordingDialog } from './MediaDialogs';
import RenderDialog from './RenderDialog';
import VersionsDrawer from './VersionsDrawer';

interface Props {
  open: StudioDialog | null;
  id: string;
  draft: TimelineDraft;
  actions: StudioActions;
  onClose: () => void;
}

/** The dialog that is open, if one is. */
export default function StudioDialogs({ open, id, draft, actions, onClose }: Readonly<Props>) {
  switch (open) {
    case null:
      return null;
    case 'recording':
      return <RecordingDialog media={draft.media} actions={actions} onClose={onClose} />;
    case 'autoEdit':
      return <AutoEditDialog busy={actions.busy} onRun={actions.runAutoEdit} onClose={onClose} />;
    case 'versions':
      return <VersionsDrawer id={id} busy={actions.busy} onRestore={actions.restore} onClose={onClose} />;
    case 'render':
      return <RenderDialog id={id} timeline={draft.timeline} saved={!draft.unsaved} flush={draft.flush} onClose={onClose} />;
    default:
      return <AssetDialog kind={open} media={draft.media} actions={actions} onClose={onClose} />;
  }
}

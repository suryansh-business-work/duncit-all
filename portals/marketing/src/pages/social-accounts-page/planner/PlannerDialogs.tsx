import { useUserData } from '@duncit/user-context';
import BulkDeleteDialog from './bulk/BulkDeleteDialog';
import { LabelsForm } from './labels-form';
import QualityDrawer from './quality/QualityDrawer';
import { RescheduleForm } from './reschedule-form';
import { canPublish } from './roles';
import type { PlannerState } from './usePlannerState';

/** The dialog a post action opened, if one is, and the quality of the post picked for it. */
export default function PlannerDialogs({ state }: Readonly<{ state: PlannerState }>) {
  const { user } = useUserData();
  const { dialog, closeDialog, shownQuality } = state;
  const posts = dialog?.posts ?? [];
  return (
    <>
      {dialog?.kind === 'DELETE' && (
        <BulkDeleteDialog
          posts={posts}
          mayDeleteFromNetworks={canPublish(user?.roles)}
          onCancel={closeDialog}
          onDelete={(fromNetworks) => state.confirmDelete(posts, fromNetworks)}
        />
      )}
      {dialog?.kind === 'TIME' && (
        <RescheduleForm count={posts.length} at={posts[0].at} onCancel={closeDialog} onSubmit={(change) => state.confirmTime(posts, change)} />
      )}
      {dialog?.kind === 'LABELS' && (
        <LabelsForm posts={posts} options={state.labels} onCancel={closeDialog} onSubmit={({ add, remove }) => state.confirmLabels(posts, add, remove)} />
      )}
      {shownQuality && (
        <QualityDrawer
          post={shownQuality}
          minScore={state.planner.minScore}
          checking={state.progress !== null}
          onCheck={() => state.planner.checkQuality([shownQuality])}
          onUseText={(text) => state.takeText(shownQuality, text)}
          onClose={state.closeQuality}
        />
      )}
    </>
  );
}

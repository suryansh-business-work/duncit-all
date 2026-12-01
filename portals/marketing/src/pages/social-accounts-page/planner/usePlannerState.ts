import { useCallback, useMemo, useRef, useState } from 'react';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { ComposerRequest } from '../publish/ComposerDialog';
import { movedToDay } from '../publish/calendar-grid';
import { useBulkChanges, type TimeChange } from './bulk/useBulkChanges';
import type { DraggedPost, Planner, PlannerPost } from './planner';
import { useQualityChecks } from './quality/useQualityChecks';
import { useCalendarSettings } from './useCalendarSettings';
import { usePostOpener } from './usePostOpener';
import { MAX_PICKED, useSelection } from './useSelection';

/** The dialog open over the calendar, and the posts it is about. */
export interface PlannerDialog {
  kind: 'DELETE' | 'TIME' | 'LABELS';
  posts: PlannerPost[];
}

/**
 * Everything the calendar can do with its posts, made once for the whole page:
 * the planner handed to every entry, the ticked posts, the open dialog, the
 * post whose quality is shown, and what the last change left undone.
 */
export function usePlannerState(onCompose: (request: ComposerRequest) => void) {
  const { t } = useTranslation();
  const { minScore, labels } = useCalendarSettings();
  const changes = useBulkChanges();
  const { setProblems } = changes;
  const { check, progress } = useQualityChecks(setProblems);
  const opener = usePostOpener(onCompose);
  const onFull = useCallback(() => notify(t('marketing.planner.tooMany', { vars: { max: MAX_PICKED } }), 'info'), [t]);
  const selection = useSelection(onFull);
  const [dialog, setDialog] = useState<PlannerDialog | null>(null);
  const [shownQuality, setShownQuality] = useState<PlannerPost | null>(null);
  const drag = useRef<DraggedPost | null>(null);
  const { picked, toggle, clear } = selection;

  /** Once the server has answered, the dialog has done its work and the ticks are used up. */
  const finish = useCallback(
    async (change: Promise<boolean>) => {
      if (!(await change)) return;
      setDialog(null);
      if (picked) clear();
    },
    [clear, picked]
  );

  const planner = useMemo<Planner>(
    () => ({
      minScore,
      picked,
      toggle,
      drag,
      edit: opener.edit,
      duplicate: opener.duplicate,
      remove: (posts) => setDialog({ kind: 'DELETE', posts }),
      reschedule: (posts) => setDialog({ kind: 'TIME', posts }),
      label: (posts) => setDialog({ kind: 'LABELS', posts }),
      toDrafts: (posts) => finish(changes.toDrafts(posts)),
      moveToDay: async (post, fromDay, toDay) => {
        if (post.at) await changes.reschedule([post], { scheduled_at: movedToDay(post.at, fromDay, toDay) });
      },
      showQuality: setShownQuality,
      checkQuality: check,
    }),
    [changes, check, finish, minScore, opener, picked, toggle]
  );

  return {
    planner,
    selection,
    labels,
    progress,
    problems: changes.problems,
    dismissProblems: () => setProblems([]),
    dialog,
    closeDialog: () => setDialog(null),
    confirmDelete: (posts: PlannerPost[], fromNetworks: boolean) => finish(changes.remove(posts, fromNetworks)),
    confirmTime: (posts: PlannerPost[], change: TimeChange) => finish(changes.reschedule(posts, change)),
    confirmLabels: (posts: PlannerPost[], add: string[], remove: string[]) => finish(changes.label(posts, add, remove)),
    shownQuality,
    closeQuality: () => setShownQuality(null),
    takeText: (post: PlannerPost, text: string) => {
      setShownQuality(null);
      return opener.editWithText(post, text);
    },
  };
}

export type PlannerState = ReturnType<typeof usePlannerState>;

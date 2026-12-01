import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { firstGraphQLError, parseApiError } from '@duncit/utils';
import type { Timeline } from '../../../composition/timeline';
import { SAVE_TIMELINE, type VideoProject } from '../../queries';
import { mediaOf, readTimeline } from './project';
import { useHistory } from './useHistory';

/** Long enough to make one save of a drag or a burst of typing. */
export const SAVE_DELAY_MS = 800;

/** `stale`: somebody else saved this video since it was read. Nothing more is saved until it is reloaded. */
export type SaveState = 'saved' | 'pending' | 'saving' | 'failed' | 'stale';

/** An error's own code, when the server gave it one. */
export const codeOf = (error: unknown): unknown => firstGraphQLError(error)?.extensions?.code;

const quiet = () => undefined;

/**
 * A video as it is being edited. Every edit is drawn at once and saved a moment
 * later, against the revision it was made on. Whatever talks to the server goes
 * through one queue, so a save never races the server's own change.
 */
export function useTimelineDraft(project: VideoProject, first: Timeline) {
  const { t } = useTranslation();
  const [save] = useMutation(SAVE_TIMELINE);
  const history = useHistory(first);
  const { current, push, show, undo: back, redo: forward } = history;
  const [media, setMedia] = useState(() => mediaOf(project));
  const [saveState, setSaveState] = useState<SaveState>('saved');

  const revision = useRef(project.revision);
  const dirty = useRef(false);
  const stale = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const inTurn = useCallback(<T,>(work: () => Promise<T>): Promise<T> => {
    const turn = queue.current.then(work);
    queue.current = turn.catch(quiet);
    return turn;
  }, []);

  const write = useCallback(async () => {
    if (!dirty.current || stale.current) return;
    const sent = current.current;
    setSaveState('saving');
    try {
      const { data } = await save({ variables: { id: project.id, input: { revision: revision.current, timeline_json: JSON.stringify(sent) } } });
      const saved = data?.saveSimulatorTimeline;
      if (!saved) throw new Error(t('simulatorEditor.save.failed'));
      revision.current = saved.revision;
      // Edited again meanwhile: what is on screen is newer, and its own save is on the way.
      dirty.current = current.current !== sent;
      const clean = readTimeline(saved.timeline_json);
      if (!dirty.current && clean && saved.timeline_json !== JSON.stringify(sent)) show(clean);
      setSaveState(dirty.current ? 'pending' : 'saved');
    } catch (error) {
      stale.current = codeOf(error) === 'STALE_REVISION';
      setSaveState(stale.current ? 'stale' : 'failed');
      if (!stale.current) notifyError(parseApiError(error, t('simulatorEditor.save.failed')));
      logs.portal.tech.error('SimulatorEditor', 'saveTimeline', { error, code: codeOf(error) });
    }
  }, [current, project.id, save, show, t]);

  /** Saves what is waiting, now. True when nothing is left unsaved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    await inTurn(write);
    return !dirty.current;
  }, [inTurn, write]);

  const queueSave = useCallback(() => {
    if (stale.current) return;
    dirty.current = true;
    setSaveState('pending');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush().catch(quiet);
    }, SAVE_DELAY_MS);
  }, [flush]);

  /** One edit. Edits with the same key in a row are undone together. */
  const apply = useCallback(
    (change: (timeline: Timeline) => Timeline, key: string | null = null) => {
      const next = change(current.current);
      if (next === current.current) return;
      push(next, key);
      queueSave();
    },
    [current, push, queueSave],
  );

  const undo = useCallback(() => {
    if (back()) queueSave();
  }, [back, queueSave]);

  const redo = useCallback(() => {
    if (forward()) queueSave();
  }, [forward, queueSave]);

  /**
   * Takes the server's own change of the video, once what is waiting is saved.
   * `replace` puts its timeline on screen as an edit that can be undone.
   */
  const fromServer = useCallback(
    async (work: () => Promise<VideoProject | undefined>, replace = false): Promise<VideoProject | null> => {
      if (!(await flush())) return null;
      const changed = await inTurn(work);
      if (!changed) return null;
      revision.current = changed.revision;
      setMedia(mediaOf(changed));
      const next = replace ? readTimeline(changed.timeline_json) : null;
      if (next) {
        clearTimeout(timer.current);
        dirty.current = false;
        push(next);
        setSaveState('saved');
      }
      return changed;
    },
    [flush, inTurn, push],
  );

  // Leaving saves what is waiting rather than dropping it. Read through a ref, so it runs on leaving only.
  const latest = useRef(flush);
  latest.current = flush;
  useEffect(
    () => () => {
      latest.current().catch(quiet);
    },
    [],
  );

  return {
    timeline: history.timeline,
    media,
    saveState,
    unsaved: saveState !== 'saved',
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    apply,
    undo,
    redo,
    flush,
    fromServer,
  };
}

export type TimelineDraft = ReturnType<typeof useTimelineDraft>;

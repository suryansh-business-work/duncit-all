import { useCallback, useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import type { SimulatorAutoEditInput } from '@duncit/gql-types';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import type { Timeline } from '../../composition/timeline';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import type { AssetKind } from '../labels';
import { ADD_ASSET, ADD_RECORDING, AUTO_EDIT, RESTORE_VIDEO, type ProjectAsset, type ProjectRecording, type VideoProject } from '../queries';
import { lengthsOf, mediaOf } from './draft/project';
import type { TimelineDraft } from './draft/useTimelineDraft';
import { addAudio, addBlur, addClip, addCue, addImage, addMarker, addText, addZoom, mergeWithNext, removeItem, splitAt, type Added, type Media, type Selection } from './edits';
import type { Seek } from './preview/useSeek';

interface Options {
  id: string;
  draft: TimelineDraft;
  media: Media;
  seek: Seek;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
}

/** What is asked before the server changes everything, and said after. */
interface Ask {
  title: string;
  message: string;
  confirmLabel: string;
  done: string;
}

/** Everything that can be put on the timeline from the toolbar at the playhead. */
export type AddKind = 'text' | 'zoom' | 'blur' | 'caption' | 'marker';

/** What the toolbars and dialogs do to the video. */
export function useStudioActions({ id, draft, media, seek, selection, onSelect }: Options) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { run, busy } = useSimulatorAction('SimulatorEditor');
  const [autoEdit] = useMutation(AUTO_EDIT);
  const [restoreVideo] = useMutation(RESTORE_VIDEO);
  const [addRecording] = useMutation(ADD_RECORDING);
  const [addAsset] = useMutation(ADD_ASSET);
  const { apply, fromServer } = draft;

  /** Puts something on the timeline and selects it, or says there was no room for it. */
  const put = useCallback(
    (make: (timeline: Timeline) => Added | null): boolean => {
      let added: Added | null = null;
      apply((timeline) => {
        added = make(timeline);
        return added?.timeline ?? timeline;
      });
      const result = added as Added | null;
      if (result) onSelect(result.selection);
      else notifyError(t('simulatorEditor.edit.noRoom'));
      return result !== null;
    },
    [apply, onSelect, t],
  );

  const add = useCallback(
    (kind: AddKind) => {
      const now = seek.now();
      const make: Record<AddKind, (timeline: Timeline) => Added | null> = {
        text: (timeline) => addText(timeline, now, t('simulatorEditor.edit.newText')),
        zoom: (timeline) => addZoom(timeline, now),
        blur: (timeline) => addBlur(timeline, now),
        caption: (timeline) => addCue(timeline, now, t('simulatorEditor.edit.newCaption')),
        marker: (timeline) => addMarker(timeline, now, t('simulatorEditor.edit.newMarker')),
      };
      put(make[kind]);
    },
    [put, seek, t],
  );

  const placeRecording = useCallback(
    (recording: Pick<ProjectRecording, 'id' | 'duration_ms'>) =>
      put((timeline) => {
        const added = addClip(timeline, recording, selection?.kind === 'clip' ? selection.id : null);
        return added && { timeline: added.timeline, selection: { kind: 'clip', id: added.id } };
      }),
    [put, selection],
  );

  const placeAsset = useCallback(
    (asset: Pick<ProjectAsset, 'id' | 'kind'>, known: Media = media) => {
      const now = seek.now();
      const { id: assetId, kind } = asset;
      return put((timeline) => (kind === 'IMAGE' ? addImage(timeline, now, assetId) : addAudio(timeline, known, now, { id: assetId, kind: kind === 'MUSIC' ? 'MUSIC' : 'VOICE' })));
    },
    [media, put, seek],
  );

  const split = useCallback(() => apply((timeline) => splitAt(timeline, seek.now())), [apply, seek]);

  const merge = useCallback(() => {
    if (selection) apply((timeline) => mergeWithNext(timeline, selection.id));
  }, [apply, selection]);

  const remove = useCallback(() => {
    if (!selection) return;
    apply((timeline) => removeItem(timeline, selection));
    onSelect(null);
  }, [apply, onSelect, selection]);

  /** Lets the server change the whole timeline, once the person agreed. */
  const replace = useCallback(
    async (operation: string, work: () => Promise<VideoProject | undefined>, ask: Ask): Promise<boolean> => {
      if (!(await confirm({ title: ask.title, message: ask.message, confirmLabel: ask.confirmLabel }))) return false;
      const changed = await run(operation, () => fromServer(work, true));
      if (!changed) return false;
      onSelect(null);
      notifySuccess(ask.done);
      return true;
    },
    [confirm, fromServer, onSelect, run],
  );

  const runAutoEdit = useCallback(
    (input: SimulatorAutoEditInput): Promise<boolean> =>
      replace('autoEdit', async () => (await autoEdit({ variables: { id, input } })).data?.autoEditSimulatorVideo, {
        title: t('simulatorEditor.autoEdit.confirmTitle'),
        message: t('simulatorEditor.autoEdit.confirmBody'),
        confirmLabel: t('simulatorEditor.autoEdit.run'),
        done: t('simulatorEditor.autoEdit.done'),
      }),
    [autoEdit, id, replace, t],
  );

  const restore = useCallback(
    (revision: number): Promise<boolean> =>
      replace('restore', async () => (await restoreVideo({ variables: { id, revision } })).data?.restoreSimulatorVideo, {
        title: t('simulatorEditor.versions.confirmTitle'),
        message: t('simulatorEditor.versions.confirmBody'),
        confirmLabel: t('simulatorEditor.versions.restore'),
        done: t('simulatorEditor.versions.restored'),
      }),
    [id, replace, restoreVideo, t],
  );

  /** Brings another recording into the video and puts it on the timeline. */
  const bringRecording = useCallback(
    async (recordingId: string): Promise<boolean> => {
      const work = async () => (await addRecording({ variables: { id, recording_id: recordingId } })).data?.addSimulatorVideoRecording;
      const changed = await run('addRecording', () => fromServer(work));
      const recording = changed?.recordings.find((entry) => entry.id === recordingId);
      return recording ? placeRecording(recording) : false;
    },
    [addRecording, fromServer, id, placeRecording, run],
  );

  /** Copies a file from Uploads into the video and puts it on the timeline. The newest asset is the one just added. */
  const bringAsset = useCallback(
    async (mediaId: string, kind: AssetKind): Promise<boolean> => {
      const work = async () => (await addAsset({ variables: { id, input: { media_id: mediaId, kind } } })).data?.addSimulatorVideoAsset;
      const changed = await run('addAsset', () => fromServer(work));
      const asset = changed?.assets.at(-1);
      return changed && asset ? placeAsset(asset, lengthsOf(mediaOf(changed))) : false;
    },
    [addAsset, fromServer, id, placeAsset, run],
  );

  return useMemo(
    () => ({ busy, add, placeRecording, placeAsset, split, merge, remove, runAutoEdit, restore, bringRecording, bringAsset }),
    [add, bringAsset, bringRecording, busy, merge, placeAsset, placeRecording, remove, restore, runAutoEdit, split],
  );
}

export type StudioActions = ReturnType<typeof useStudioActions>;

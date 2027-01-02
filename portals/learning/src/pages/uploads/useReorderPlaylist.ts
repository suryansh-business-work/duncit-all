import { useCallback, useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { saveErrorMessage } from '@duncit/tutorial-form';
import { LEARNING_PORTAL_LOGGER } from '../../lib/learning';
import { LEARNING_PORTAL_VIDEOS, REORDER_LEARNING_PLAYLIST } from './queries';
import { messageOf, UPLOADS_LOG_PAGE } from './uploadRules';
import { PORTAL_VIDEOS_PAGE_SIZE, useLearningPlaylists, type PortalVideo } from './useLearningPlaylists';

/** One step: the item at `index` swaps with its neighbour `delta` (-1 up, +1 down). */
export function moveOne<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const next = list.slice();
  next.splice(index + delta, 0, ...next.splice(index, 1));
  return next;
}

/**
 * The state of the reorder dialog: which console and playlist, the videos of
 * that playlist in the order being edited, and the save. The order starts as
 * the server's and is only the manager's own once they move something.
 */
export function useReorderPlaylist(initialPortal: string, onSaved: () => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [portal, setPortal] = useState(initialPortal);
  const [playlist, setPlaylist] = useState('');
  const [edited, setEdited] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const { rows, total, playlists, loading, error, reload } = useLearningPlaylists(portal);

  const stored = useMemo(() => rows.filter((row) => row.playlist === playlist), [rows, playlist]);
  const ids = edited ?? stored.map((row) => row.id);
  const items = useMemo(() => {
    const byId = new Map<string, PortalVideo>(stored.map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }, [ids, stored]);

  const choosePortal = useCallback((value: string) => {
    setPortal(value);
    setPlaylist('');
    setEdited(null);
  }, []);
  const choosePlaylist = useCallback((value: string) => {
    setPlaylist(value);
    setEdited(null);
  }, []);
  const move = useCallback((index: number, delta: -1 | 1) => setEdited(moveOne(ids, index, delta)), [ids]);

  const save = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    let saved = false;
    try {
      await client.mutate({ mutation: REORDER_LEARNING_PLAYLIST, variables: { portal, playlist, ids }, refetchQueries: [LEARNING_PORTAL_VIDEOS] });
      notifySuccess(t('learning.uploads.orderSaved'));
      setEdited(null);
      onSaved();
      saved = true;
    } catch (cause) {
      LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'playlistReorder', { message: messageOf(cause) });
      notifyError(saveErrorMessage(cause, t('learning.uploads.orderFailed')));
    } finally {
      setSaving(false);
    }
    return saved;
  }, [client, ids, onSaved, playlist, portal, t]);

  // A console with more videos than one page holds cannot be reordered safely from a partial list.
  const truncated = total > rows.length;
  return {
    portal,
    playlist,
    playlists,
    items,
    loading,
    error,
    reload,
    saving,
    truncated,
    maxVideos: PORTAL_VIDEOS_PAGE_SIZE,
    canSave: edited !== null && !saving && !truncated,
    choosePortal,
    choosePlaylist,
    move,
    save,
  };
}

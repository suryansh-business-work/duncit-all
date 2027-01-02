import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { TOGGLE_SAVED_POD } from '../explore-page/queries';

interface ToggleData {
  toggleSavedPod: { saved: boolean };
}

/**
 * Removes a pod from Saved Items. The server's mutation is a toggle, so a pod
 * already removed elsewhere comes back saved — it is toggled once more, and the
 * member's intent (not saved) holds. Native twin: useSavedPods.unsave.
 */
export function useUnsavePod(onRemoved: () => Promise<unknown>) {
  const [toggle] = useMutation<ToggleData>(TOGGLE_SAVED_POD);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const unsave = async (podDocId: string) => {
    setBusyId(podDocId);
    setFailed(false);
    try {
      const options = { variables: { pod_doc_id: podDocId } };
      const first = await toggle(options);
      if (first.data?.toggleSavedPod.saved) await toggle(options);
      await onRemoved();
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return { unsave, busyId, failed };
}

import { useCallback, useState } from 'react';
import type { ExperienceSystem } from '../system';
import { usePermissions } from '../useExperience';

/** What an editor's form is given by its page. `key` changes when it has to start again from what is saved now. */
export function useEditorRound({ permissions }: ExperienceSystem, id: string | undefined, refetch: () => Promise<unknown>) {
  const { can } = usePermissions();
  const [round, setRound] = useState(0);

  const onReload = useCallback(async () => {
    await refetch();
    setRound((times) => times + 1);
  }, [refetch]);

  return { key: `${id ?? 'new'}-${round}`, canPublish: can(permissions.publish), onReload };
}

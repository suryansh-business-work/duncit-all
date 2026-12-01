import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorAccessInput } from '@duncit/gql-types';
import { MY_SIMULATOR_ACCESS } from '../shared/access';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { REMOVE_ACCESS, SAVE_ACCESS } from './queries';

// The change may be about the person making it, and every page shows what they may do.
const ALSO = { refetchQueries: [{ query: MY_SIMULATOR_ACCESS }] };

/** Saving and removing access, then reading the whole overview again. Answers whether it worked. */
export function useAccessWrites(reload: () => Promise<unknown>) {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorAccess');
  const [saveMutation] = useMutation(SAVE_ACCESS, ALSO);
  const [removeMutation] = useMutation(REMOVE_ACCESS, ALSO);

  const finish = useCallback(
    async (operation: string, work: () => Promise<unknown>, done: string): Promise<boolean> => {
      const result = await run(
        operation,
        async () => {
          await work();
          return true;
        },
        done,
      );
      if (result) await reload();
      return result === true;
    },
    [reload, run],
  );

  const save = useCallback(
    (input: SimulatorAccessInput) => finish('saveAccess', () => saveMutation({ variables: { input } }), t('shell.common.saved')),
    [finish, saveMutation, t],
  );
  const remove = useCallback(
    (id: string) => finish('removeAccess', () => removeMutation({ variables: { id } }), t('simulatorAdmin.access.removed')),
    [finish, removeMutation, t],
  );
  return { busy, save, remove };
}

export type AccessWrites = ReturnType<typeof useAccessWrites>;

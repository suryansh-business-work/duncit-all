import { useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { notifyError, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { CREATE_FLAG, DELETE_FLAG, SET_FLAG, UPDATE_FLAG, blankFlag, type FeatureFlagRow, type FlagEdit } from './queries';

/**
 * Everything the Feature Flags page does to a flag: switch, create, edit,
 * delete. Both views (Groups and All flags) call the same actions, and every
 * write refreshes both, because a group switch changes what its children
 * effectively are.
 */
export function useFlagActions() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const refetchRef = useRef<(() => void) | null>(null);
  const [setFlag] = useMutation(SET_FLAG);
  const [createFlag] = useMutation(CREATE_FLAG);
  const [updateFlag] = useMutation(UPDATE_FLAG);
  const [deleteFlag] = useMutation(DELETE_FLAG);

  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<FlagEdit>(blankFlag);
  const [busy, setBusy] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = () => {
    refetchRef.current?.();
    client.refetchQueries({ include: ['FeatureFlags'] }).catch((error: unknown) => notifyError(parseApiError(error)));
  };

  const openCreate = () => {
    setEditing(blankFlag);
    setOpError(null);
    setEditOpen(true);
  };

  const openEdit = (f: FeatureFlagRow) => {
    setEditing({
      id: f.id,
      key: f.key,
      name: f.name,
      description: f.description ?? '',
      enabled: f.enabled,
      parent_key: f.parent_key ?? '',
      is_system: f.is_system,
    });
    setOpError(null);
    setEditOpen(true);
  };

  const toggle = async (f: FeatureFlagRow) => {
    try {
      await setFlag({ variables: { flag_id: f.id, enabled: !f.enabled } });
      setToast(`${f.name} ${f.enabled ? 'disabled' : 'enabled'}`);
      refresh();
    } catch (error: unknown) {
      setToast(parseApiError(error));
    }
  };

  const submit = async () => {
    setBusy(true);
    setOpError(null);
    const parent_key = editing.parent_key || null;
    try {
      if (editing.id) {
        const input = { name: editing.name, description: editing.description, enabled: editing.enabled };
        // A system flag's group is fixed, so it is never sent for one.
        const withGroup = editing.is_system ? input : { ...input, parent_key };
        await updateFlag({ variables: { flag_id: editing.id, input: withGroup } });
      } else {
        await createFlag({
          variables: {
            input: {
              key: editing.key.toLowerCase().trim(),
              name: editing.name,
              description: editing.description,
              enabled: editing.enabled,
              parent_key,
            },
          },
        });
      }
      setEditOpen(false);
      setToast(t('shell.common.saved'));
      refresh();
    } catch (error: unknown) {
      setOpError(parseApiError(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (f: FeatureFlagRow) => {
    const ok = await confirm({
      title: t('tech.featureFlags.deleteFlag'),
      message: `Delete flag "${f.key}"?`,
      destructive: true,
      confirmLabel: t('shell.common.delete'),
    });
    if (!ok) return;
    try {
      await deleteFlag({ variables: { flag_id: f.id } });
      refresh();
    } catch (error: unknown) {
      notifyError(parseApiError(error));
    }
  };

  return {
    refetchRef,
    editOpen,
    editing,
    setEditing,
    busy,
    opError,
    toast,
    closeToast: () => setToast(null),
    closeEdit: () => setEditOpen(false),
    openCreate,
    openEdit,
    toggle,
    submit,
    remove,
  };
}

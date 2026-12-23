import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { WEBSITE_BANNER_LIMITS } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { DELETE_WEBSITE_BANNER, SET_WEBSITE_BANNER_ENABLED, SET_WEBSITE_BANNER_PRIORITY, type BannerRow } from './queries';

const B = 'websiteApp.banners';

/** What a banner's row can do at once: go live or off, move up or down, be deleted. Each says how it went. */
export function useBannerActions(onChanged: () => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [setEnabled] = useMutation(SET_WEBSITE_BANNER_ENABLED);
  const [setPriority] = useMutation(SET_WEBSITE_BANNER_PRIORITY);
  const [remove] = useMutation(DELETE_WEBSITE_BANNER);

  const toggle = async (row: BannerRow, enabled: boolean) => {
    try {
      await setEnabled({ variables: { id: row.id, enabled } });
      notifySuccess(t(enabled ? `${B}.turnedOn` : `${B}.turnedOff`, { vars: { name: row.name } }));
      onChanged();
    } catch (error) {
      notifyError(parseApiError(error, t(`${B}.toggleFailed`)));
    }
  };

  /** One step up or down, kept within 0 and the limit. */
  const move = async (row: BannerRow, step: 1 | -1) => {
    const priority = Math.min(WEBSITE_BANNER_LIMITS.priority, Math.max(0, row.priority + step));
    try {
      await setPriority({ variables: { id: row.id, priority } });
      onChanged();
    } catch (error) {
      notifyError(parseApiError(error, t(`${B}.priorityFailed`)));
    }
  };

  const destroy = async (row: BannerRow) => {
    const yes = await confirm({
      title: t(`${B}.deleteTitle`),
      message: t(`${B}.deleteBody`, { vars: { name: row.name } }),
      confirmLabel: t('shell.common.delete'),
      destructive: true,
    });
    if (!yes) return;
    try {
      await remove({ variables: { id: row.id } });
      notifySuccess(t(`${B}.deleted`));
      onChanged();
    } catch (error) {
      notifyError(parseApiError(error, t(`${B}.deleteFailed`)));
    }
  };

  return { toggle, move, destroy };
}

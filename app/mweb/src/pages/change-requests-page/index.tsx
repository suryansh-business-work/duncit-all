import { Stack } from '@mui/material';
import type { PodChangeRole } from '@duncit/utils';
import {
  ChangeRequestBoard,
  useTranslation as useChangeRequestTranslation,
} from '@duncit/pod-change-requests';
import PageBackHeader from '../pod-pending-page/PageBackHeader';
import { notifySuccess } from '../../components/notify';
import { useOpenRequestPod } from '../../components/studio-pods/useOpenRequestPod';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Change Requests, for a partner on their phone.
 *
 * Each studio opens it for its own role (`/venues/change-requests`,
 * `/host/change-requests`, `/clubs/change-requests`), the same filter the
 * Partner app applies. `/change-requests` keeps every role: it is where the
 * notification, the email CTA and the WhatsApp link land, so it must answer for
 * whoever taps it.
 *
 * The page draws the calm back bar itself (the native screen's StackScreen,
 * rule 27), so the board's own heading is hidden. The tab title comes from the
 * shared route table (server/meta-routes.ts), like every other mWeb route.
 */
export default function ChangeRequestsPage({ role }: Readonly<{ role?: PodChangeRole }>) {
  const { t } = useTranslation();
  // The board's own translator carries the `changeRequest.*` fallback bundle.
  const { t: tBoard } = useChangeRequestTranslation();
  const openPod = useOpenRequestPod();

  return (
    <Stack spacing={2.5} sx={{ pb: 2, ...RISE_CHILDREN_SX }} data-testid="change-requests-screen">
      <PageBackHeader
        title={tBoard('changeRequest.sectionTitle')}
        backLabel={t('mweb.common.goBack')}
      />
      <ChangeRequestBoard role={role} hideHeader appearance="member" onChanged={notifySuccess} onOpenPod={openPod} />
    </Stack>
  );
}

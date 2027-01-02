import { clubWaLogCaption, clubWaStatusCaption, type ClubWaView } from '@duncit/forms/schemas';

import { SurfaceCard } from '@/components/SurfaceCard';
import { NavRow, RowDivider } from '@/components/club-admin/NavRow';
import { useClubWhatsappLog } from '@/hooks/useClubWhatsappLog';
import { useClubWhatsappStatus } from '@/hooks/useClubWhatsappStatus';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  clubId: string;
  /** The update to followers opens only once the club's settings are read. */
  canWrite: boolean;
  onView: (view: ClubWaView) => void;
}

/** The hub's other doors: the preview, what is waiting, the update to followers and the log. */
export function WhatsappHubLinks({ clubId, canWrite, onView }: Readonly<Props>) {
  const { t } = useTranslation();
  const { status } = useClubWhatsappStatus(clubId, t('mweb.common.somethingWentWrong'));
  const log = useClubWhatsappLog(clubId);

  return (
    <SurfaceCard padding={0} testID="club-wa-links">
      <NavRow
        testID="club-wa-row-preview"
        icon="visibility"
        label={t('directory.clubs.whatsapp.previewTitle')}
        caption={t('directory.clubs.whatsapp.sendTest')}
        onPress={() => onView('preview')}
      />
      <RowDivider />
      <NavRow
        testID="club-wa-row-status"
        icon="sync"
        label={t('directory.clubs.whatsapp.statusTitle')}
        caption={status ? clubWaStatusCaption(t, status) : undefined}
        onPress={() => onView('status')}
      />
      {canWrite ? (
        <>
          <RowDivider />
          <NavRow
            testID="club-wa-row-write"
            icon="send"
            label={t('directory.clubs.whatsapp.message.title')}
            caption={t('directory.clubs.whatsapp.hub.onceADay')}
            onPress={() => onView('write')}
          />
        </>
      ) : null}
      <RowDivider />
      <NavRow
        testID="club-wa-row-log"
        icon="history"
        label={t('directory.clubs.whatsapp.logTitle')}
        caption={log.isLoading || log.hasError ? undefined : clubWaLogCaption(t, log.total)}
        onPress={() => onView('log')}
      />
    </SurfaceCard>
  );
}

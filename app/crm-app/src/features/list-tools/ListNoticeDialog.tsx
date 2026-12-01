import { StatusBox } from '@/components/settings-editors/StatusBox';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

interface Props {
  /** What went wrong; null keeps it closed. */
  message: string | null;
  onClose: () => void;
  testID: string;
}

/** Why a download could not be handed over. The sheet it was asked from is already closed. */
export function ListNoticeDialog({ message, onClose, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet
      open={message !== null}
      title={t('shell.table.download')}
      onClose={onClose}
      testID={testID}
    >
      {message ? <StatusBox tone="danger" message={message} testID={`${testID}-message`} /> : null}
    </TabSheet>
  );
}

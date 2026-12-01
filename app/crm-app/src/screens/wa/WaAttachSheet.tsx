import { ActionSheet } from '@/components/ActionSheet';
import type { WaAttach } from '@/features/wa/useWaAttach';
import { useTranslation } from '@/hooks/useTranslation';

/** Where a message's file comes from: the photo library, or any file on the phone. */
export function WaAttachSheet({ attach }: Readonly<{ attach: WaAttach }>) {
  const { t } = useTranslation();
  return (
    <ActionSheet
      open={attach.choosing}
      title={t('crmWaGen.media.attach')}
      actions={[
        {
          key: 'photo',
          label: t('crmApp.wa.pickPhoto'),
          icon: 'photo-library',
          onPress: attach.photo,
        },
        { key: 'file', label: t('crmApp.wa.pickFile'), icon: 'folder-open', onPress: attach.file },
      ]}
      onClose={attach.close}
      testID="wa-media-sheet"
    />
  );
}

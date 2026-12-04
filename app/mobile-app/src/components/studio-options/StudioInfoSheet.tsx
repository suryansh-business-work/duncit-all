import { Text } from 'tamagui';
import type { StudioOptionItem } from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * The ⓘ explanation of one Studio option, as a bottom sheet: its title and a
 * sentence or two on what the page is for — the same text mWeb's sheet and the
 * Partner app's popover show.
 */
export function StudioInfoSheet({
  item,
  onClose,
}: Readonly<{ item: StudioOptionItem | null; onClose: () => void }>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open={item !== null}
      onClose={onClose}
      testID="studio-info-sheet"
      title={item ? t(item.labelKey) : ''}
      closeLabel={t('studioMenu.infoClose')}
      variant="sheet"
    >
      {item ? (
        <Text fontSize={15} lineHeight={22} color="$muted">
          {t(item.infoKey)}
        </Text>
      ) : null}
    </DuncitDialog>
  );
}

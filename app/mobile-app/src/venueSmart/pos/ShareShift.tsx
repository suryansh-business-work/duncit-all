import { Share } from 'react-native';
import { venuePosRowsText, venuePosShiftRows } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { VsPosShiftFragment } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { money } from './money';

/** A shift's summary through the phone's share sheet: a print app, WhatsApp or email. */
export function ShareShift({
  shift,
  testID,
}: Readonly<{ shift: VsPosShiftFragment; testID: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const share = () => {
    const title = t('venueSmartPos.summary.title');
    const rows = venuePosShiftRows(t, shift, {
      money: (paise) => money(paise),
      when: (iso) => formatDateTime(iso),
    });
    fireAndForget(Share.share({ message: venuePosRowsText(title, rows), title }));
  };
  return (
    <DuncitButton
      testID={testID}
      label={t('venueSmartPos.summary.share')}
      variant="outline"
      tone="neutral"
      fullWidth
      onPress={share}
    />
  );
}

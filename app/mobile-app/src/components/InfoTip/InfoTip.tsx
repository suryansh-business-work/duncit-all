import { useState } from 'react';
import { Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text } from 'tamagui';

import { DuncitDialog } from '@/components/DuncitDialog/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export interface InfoTipProps {
  /** The sheet's heading — the field or section it explains. */
  title: string;
  /** The longer explanation; the field keeps one line of hint under it. */
  text: string;
  testID: string;
}

/**
 * An ⓘ beside a label that opens its longer explanation in a bottom sheet —
 * the native twin of the web HelpTip, used where a form field needs more than
 * its one-line hint (Minimum spend, Deposit, GST, free booking).
 */
export function InfoTip({ title, text, testID }: Readonly<InfoTipProps>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        testID={testID}
        role="button"
        aria-label={t('studioMenu.infoButton', { vars: { label: title } })}
        hitSlop={12}
        onPress={() => setOpen(true)}
      >
        <MaterialIcons name="info-outline" size={18} color={muted} />
      </Pressable>
      <DuncitDialog
        open={open}
        onClose={() => setOpen(false)}
        testID={`${testID}-sheet`}
        title={title}
        closeLabel={t('studioMenu.infoClose')}
        variant="sheet"
      >
        <Text fontSize={15} lineHeight={22} color="$muted">
          {text}
        </Text>
      </DuncitDialog>
    </>
  );
}

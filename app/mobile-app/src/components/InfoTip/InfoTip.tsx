import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export interface InfoTipProps {
  /** The button's accessible name and the dialog's title — what the text answers ("Why this setting?"). */
  label: string;
  /** What the dialog says. */
  text: string;
  testID: string;
}

/**
 * An info glyph beside a setting that explains it — the native twin of
 * @duncit/ui `HelpTip`. A phone has no hover, so a tap opens the text in a
 * small dialog, which a screen reader announces as it opens; the button keeps
 * its own name rather than the sentence (the same as HelpTip's `describeChild`).
 */
export function InfoTip({ label, text, testID }: Readonly<InfoTipProps>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [open, setOpen] = useState(false);

  return (
    <>
      <XStack
        testID={testID}
        role="button"
        tabIndex={0}
        aria-label={label}
        onPress={() => setOpen(true)}
        pressStyle={PRESS_STYLE.inline}
        hitSlop={12}
      >
        <MaterialIcons name="info-outline" size={18} color={muted} />
      </XStack>
      <DuncitDialog
        open={open}
        onClose={() => setOpen(false)}
        testID={`${testID}-dialog`}
        variant="center"
        title={label}
        closeLabel={t('mweb.common.close')}
      >
        <Text testID={`${testID}-text`} fontSize={14} color="$muted" lineHeight={20}>
          {text}
        </Text>
      </DuncitDialog>
    </>
  );
}

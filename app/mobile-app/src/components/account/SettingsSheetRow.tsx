import { useState, type ReactNode } from 'react';
import { Text } from 'tamagui';

import { DuncitDialog } from '@/components/DuncitDialog/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';
import { SettingsRow, type SettingsIcon } from './SettingsRow';

/** A row that opens its setting in a sheet. mWeb twin: account-page/SettingsSheetRow. */
export function SettingsSheetRow({
  testID,
  icon,
  title,
  subtitle,
  value,
  children,
}: Readonly<{
  testID: string;
  icon: SettingsIcon;
  title: string;
  subtitle?: string;
  /** The current choice, shown before the chevron. */
  value?: string;
  children: ReactNode;
}>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsRow
        testID={testID}
        icon={icon}
        title={title}
        subtitle={subtitle}
        onPress={() => setOpen(true)}
        right={
          value ? (
            <Text fontSize={13} color="$muted">
              {value}
            </Text>
          ) : null
        }
      />
      <DuncitDialog
        open={open}
        onClose={() => setOpen(false)}
        testID={`${testID}-sheet`}
        title={title}
        closeLabel={t('mweb.common.close')}
      >
        {children}
      </DuncitDialog>
    </>
  );
}

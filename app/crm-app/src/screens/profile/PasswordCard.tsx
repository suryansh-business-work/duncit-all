import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE } from '@/constants/design';
import { displayDateTime } from '@/features/reminders/reminderTime';
import type { Translate } from '@/i18n/fallback';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { ChangePasswordSheet } from './ChangePasswordSheet';

interface Props {
  hasPassword: boolean;
  changedAt: string | null | undefined;
  /** Reload the sign-in facts once a change lands, so "last changed" moves. */
  onChanged: () => void;
}

function passwordStatus(t: Translate, hasPassword: boolean, changedAt: Props['changedAt']): string {
  if (!hasPassword) return t('shell.profile.security.noPassword');
  if (!changedAt) return t('shell.profile.security.neverChanged');
  return t('shell.profile.security.lastChanged', { vars: { when: displayDateTime(changedAt) } });
}

/** The account password: when it last changed, and the way to change it. */
export function PasswordCard({ hasPassword, changedAt, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <Card title={t('shell.profile.security.passwordTitle')} testID="profile-password">
      <Text color="$muted" fontSize="$2">
        {t('shell.profile.security.passwordHint')}
      </Text>
      <Text testID="profile-password-status">{passwordStatus(t, hasPassword, changedAt)}</Text>
      {done ? (
        <TabAlert tone="success" onClose={() => setDone(false)} testID="profile-password-changed">
          {t('shell.profile.security.passwordChanged')}
        </TabAlert>
      ) : null}
      <XStack>
        <DuncitButton
          label={
            hasPassword
              ? t('shell.profile.security.changePassword')
              : t('shell.profile.security.createPassword')
          }
          onPress={() => {
            setDone(false);
            setOpen(true);
          }}
          variant="outline"
          icon={<MaterialIcons name="vpn-key" size={MOBILE.iconSm} color={theme.accentText?.val} />}
          testID="profile-change-password"
        />
      </XStack>
      {open ? (
        <ChangePasswordSheet
          hasPassword={hasPassword}
          onClose={() => setOpen(false)}
          onChanged={() => {
            setOpen(false);
            setDone(true);
            onChanged();
          }}
        />
      ) : null}
    </Card>
  );
}
